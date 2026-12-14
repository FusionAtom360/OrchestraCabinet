import { act, render } from '@testing-library/react';
import axe from 'axe-core';
import type { SessionState } from '../data';
import { App } from '../App';
import { ROUTES } from './routes';

const data = vi.hoisted(() => ({
  emit: undefined as undefined | ((state: SessionState) => void),
}));

vi.mock('../data', () => ({
  describeAuthError: () => '',
  listPeople: () => Promise.resolve([]),
  listConcerts: () => Promise.resolve([]),
  listChairs: () => Promise.resolve([]),
  saveChair: vi.fn(),
  copySeatingBetween: vi.fn(),
  listPieces: () => Promise.resolve([]),
  listParts: () => Promise.resolve([]),
  listAssignments: () => Promise.resolve([]),
  saveAssignment: vi.fn(),
  removeAssignment: vi.fn(),
  savePerson: vi.fn(),
  subscribeSession: (cb: (state: SessionState) => void) => {
    data.emit = cb;
    return () => {
      data.emit = undefined;
    };
  },
  signInWithGoogle: vi.fn(),
  signOutUser: vi.fn(),
  isConfigured: true,
  listHistory: vi.fn().mockResolvedValue({ entries: [], next: null }),
  revertEntry: vi.fn(),
  loadHome: () =>
    Promise.resolve({
      events: [{ id: 'e', type: 'rehearsal', date: new Date('2026-11-18T01:00:00Z') }],
      deadlines: [{ label: 'Seating posted', date: new Date('2026-11-13T20:00:00Z') }],
      concert: { id: 'c', title: 'Fall', startsAt: new Date('2026-12-06T03:30:00Z') },
      warnings: [{ type: 'unassigned-chair', chairId: 'x', message: 'Horn 2 has no person.' }],
      links: [{ label: 'OneDrive Librarian folder', url: 'https://example.org/f' }],
      reads: [],
    }),
  getPinnedLinks: () => Promise.resolve([{ label: 'Folder', url: 'https://example.org/f' }]),
  savePinnedLinks: vi.fn(),
  HISTORY_PAGE_SIZE: 50,
  listEventsInRange: vi.fn().mockResolvedValue([]),
  listConcertOptions: vi.fn().mockResolvedValue([]),
  listConcertEvents: vi.fn().mockResolvedValue([]),
  saveEvent: vi.fn(),
  deleteEvent: vi.fn(),
}));

// jsdom has no layout, so colour contrast is checked in the browser test (tests/e2e/shell.spec.ts)
// and against theme.css (theme.test.ts).
async function seriousViolations(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false }, region: { enabled: true } },
  });
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
}

function show(state: SessionState) {
  const view = render(<App />);
  act(() => data.emit?.(state));
  return view;
}

describe('axe: no serious violations', () => {
  afterEach(() => {
    window.location.hash = '';
  });

  it.each(ROUTES.map((r) => [r.label, r.path] as const))(
    'on the %s screen',
    async (_label, path) => {
      window.location.hash = `#${path}`;
      const { container } = show({
        status: 'ready',
        user: { email: 'admin@example.com', role: 'admin' },
      });
      expect(await seriousViolations(container)).toEqual([]);
    },
  );

  it('on the Admin screen for an editor', async () => {
    window.location.hash = '#/admin';
    const { container } = show({
      status: 'ready',
      user: { email: 'editor@example.com', role: 'editor' },
    });
    expect(await seriousViolations(container)).toEqual([]);
  });

  it('with the user menu open', async () => {
    const { container, getByRole } = show({
      status: 'ready',
      user: { email: 'editor@example.com', role: 'editor' },
    });
    act(() => getByRole('button', { name: /account menu/i }).click());
    expect(await seriousViolations(container)).toEqual([]);
  });

  it.each([
    ['sign-in', { status: 'signedOut' } as SessionState],
    ['unverified', { status: 'unverified', email: 'x@example.com' } as SessionState],
    ['no-access', { status: 'denied', email: 'x@example.com' } as SessionState],
    ['error', { status: 'error', email: 'x@example.com' } as SessionState],
  ])('on the %s screen', async (_name, state) => {
    const { container } = show(state);
    expect(await seriousViolations(container)).toEqual([]);
  });
});
