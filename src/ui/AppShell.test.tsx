import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SessionState } from '../data';
import { App } from '../App';
import { ROUTES } from './routes';

const data = vi.hoisted(() => ({
  emit: undefined as undefined | ((state: SessionState) => void),
  signOutUser: vi.fn(),
}));

vi.mock('../data', () => ({
  describeAuthError: () => '',
  listPeople: () => Promise.resolve([]),
  savePerson: vi.fn(),
  subscribeSession: (cb: (state: SessionState) => void) => {
    data.emit = cb;
    return () => {
      data.emit = undefined;
    };
  },
  signInWithGoogle: vi.fn(),
  signOutUser: data.signOutUser,
  isConfigured: true,
  listHistory: vi.fn().mockResolvedValue({ entries: [], next: null }),
  revertEntry: vi.fn(),
  loadHome: () => new Promise(() => {}),
  HISTORY_PAGE_SIZE: 50,
}));

const editor: SessionState = { status: 'ready', user: { email: 'e@example.com', role: 'editor' } };
const admin: SessionState = { status: 'ready', user: { email: 'a@example.com', role: 'admin' } };

function signedIn(state: SessionState) {
  render(<App />);
  act(() => data.emit?.(state));
}

beforeEach(() => {
  window.location.hash = '';
  data.signOutUser.mockReset();
});

describe('app shell', () => {
  it('has a header with the supplied logo, a main navigation and a main region', () => {
    signedIn(editor);
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('img', { name: "The Master's University" })).toBeVisible();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeVisible();
    expect(screen.getByRole('main')).toBeVisible();
  });

  it('lists every screen in order for an admin', () => {
    signedIn(admin);
    const links = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      'Home',
      'People',
      'Library',
      'Concerts',
      'Seating',
      'Assignments',
      'Calendar',
      'Folder print list',
      'Generators',
      'Hiring needs',
      'Sign-ups',
      'History',
      'Admin',
    ]);
  });

  it('groups the navigation and lists every route exactly once', () => {
    signedIn(admin);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const source = within(nav).getByRole('list', { name: 'Source of truth' });
    expect(
      within(source)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['People', 'Library', 'Concerts', 'Seating', 'Assignments', 'Calendar']);
    const outputs = within(nav).getByRole('list', { name: 'Outputs' });
    expect(
      within(outputs)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['Folder print list', 'Generators', 'Hiring needs']);
    const hrefs = within(nav)
      .getAllByRole('link')
      .map((l) => l.getAttribute('href'));
    expect(hrefs).toEqual(ROUTES.map((r) => `#${r.path}`));
    expect(new Set(hrefs).size).toBe(ROUTES.length);
  });

  it('puts the logo, the title and the signed-in user and role in the sidebar', () => {
    signedIn(admin);
    const side = screen.getByRole('banner');
    expect(within(side).getByText('Orchestra Cabinet')).toBeVisible();
    const who = within(side).getByRole('button', { name: /account menu/i });
    expect(who).toHaveTextContent('a@example.com');
    expect(who).toHaveTextContent('Admin');
  });

  it('hides Admin from an editor', () => {
    signedIn(editor);
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
    expect(screen.getByRole('link', { name: 'History' })).toBeVisible();
  });

  it('marks the current screen and shows its heading', async () => {
    signedIn(editor);
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('link', { name: 'People' }));
    expect(screen.getByRole('link', { name: 'People' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('heading', { level: 1, name: 'People' })).toBeVisible();
  });

  it('shows a placeholder heading for each screen from the address', () => {
    window.location.hash = '#/sign-ups';
    signedIn(editor);
    expect(screen.getByRole('heading', { level: 1, name: 'Sign-ups' })).toBeVisible();
  });

  it('tells an editor who opens the Admin address that it is for admins only', () => {
    window.location.hash = '#/admin';
    signedIn(editor);
    expect(screen.getByRole('main')).toHaveTextContent(/only admins/i);
  });

  it('offers a skip link as the first focusable element', async () => {
    signedIn(editor);
    await userEvent.tab();
    expect(screen.getByRole('link', { name: /skip to main content/i })).toHaveFocus();
  });

  it('opens the user menu with the email and role, and signs out from it', async () => {
    signedIn(editor);
    const button = screen.getByRole('button', { name: /account menu/i });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveTextContent('e@example.com');
    expect(screen.getByText(/editor/i, { selector: '[data-role]' })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(data.signOutUser).toHaveBeenCalled();
  });

  it('closes the user menu with Escape and returns focus to its button', async () => {
    signedIn(editor);
    const button = screen.getByRole('button', { name: /account menu/i });
    await userEvent.click(button);
    await userEvent.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  });
});
