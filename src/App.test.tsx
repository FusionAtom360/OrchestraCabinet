import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SessionState } from './data';
import { App } from './App';

const data = vi.hoisted(() => ({
  emit: undefined as undefined | ((state: SessionState) => void),
  signInWithEmail: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOutUser: vi.fn(),
  isConfigured: true,
}));

vi.mock('./data', async () => {
  const actual = await vi.importActual<typeof import('./data/authErrors')>('./data/authErrors');
  return {
    describeAuthError: actual.describeAuthError,
    subscribeSession: (cb: (state: SessionState) => void) => {
      data.emit = cb;
      return () => {
        data.emit = undefined;
      };
    },
    signInWithEmail: data.signInWithEmail,
    signInWithGoogle: data.signInWithGoogle,
    signOutUser: data.signOutUser,
    listHistory: vi.fn().mockResolvedValue({ entries: [], next: null }),
    revertEntry: vi.fn(),
    HISTORY_PAGE_SIZE: 50,
    get isConfigured() {
      return data.isConfigured;
    },
  };
});

function emit(state: SessionState) {
  act(() => data.emit?.(state));
}

beforeEach(() => {
  data.isConfigured = true;
  data.signInWithEmail.mockReset();
  data.signInWithGoogle.mockReset();
  data.signOutUser.mockReset();
});

describe('App', () => {
  it('shows a loading message until the session is known', () => {
    render(<App />);
    expect(screen.getByRole('status')).toHaveTextContent(/loading/i);
  });

  it('shows the sign-in screen with labelled fields when signed out', () => {
    render(<App />);
    emit({ status: 'signedOut' });
    expect(screen.getByRole('heading', { level: 1, name: 'TMU Orchestra Cabinet' })).toBeVisible();
    expect(screen.getByLabelText('Email')).toBeVisible();
    expect(screen.getByLabelText('Password')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeVisible();
  });

  it('signs in with email and password', async () => {
    data.signInWithEmail.mockResolvedValue(undefined);
    render(<App />);
    emit({ status: 'signedOut' });
    await userEvent.type(screen.getByLabelText('Email'), 'a@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'secret12');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(data.signInWithEmail).toHaveBeenCalledWith('a@example.com', 'secret12');
  });

  it('shows a plain message when sign-in fails', async () => {
    data.signInWithEmail.mockRejectedValue({ code: 'auth/invalid-credential' });
    render(<App />);
    emit({ status: 'signedOut' });
    await userEvent.type(screen.getByLabelText('Email'), 'a@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/email or password is not right/i);
  });

  it('signs in with Google', async () => {
    data.signInWithGoogle.mockResolvedValue(undefined);
    render(<App />);
    emit({ status: 'signedOut' });
    await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    expect(data.signInWithGoogle).toHaveBeenCalled();
  });

  it('says so when the app has no Firebase config', () => {
    data.isConfigured = false;
    render(<App />);
    emit({ status: 'signedOut' });
    expect(screen.getByRole('alert')).toHaveTextContent(/not set up/i);
  });

  it('tells a signed-in user who is not on the allowlist to ask an admin, and offers sign out', async () => {
    render(<App />);
    emit({ status: 'denied', email: 'x@example.com' });
    expect(screen.getByRole('alert')).toHaveTextContent('x@example.com');
    expect(screen.getByRole('alert')).toHaveTextContent(/ask an admin/i);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(data.signOutUser).toHaveBeenCalled();
  });

  it('shows a retry message when the allowlist could not be read', () => {
    render(<App />);
    emit({ status: 'error', email: 'x@example.com' });
    expect(screen.getByRole('alert')).toHaveTextContent(/could not check/i);
  });

  it('lands an allowlisted user on the home screen', async () => {
    render(<App />);
    emit({ status: 'ready', user: { email: 'e@example.com', role: 'editor' } });
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: /account menu/i }));
    expect(screen.getByText('e@example.com')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(data.signOutUser).toHaveBeenCalled();
  });
});
