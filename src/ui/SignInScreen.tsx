import { useState, type FormEvent } from 'react';
import { describeAuthError, isConfigured, signInWithEmail, signInWithGoogle } from '../data';
import { Logo } from './Logo';

export function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (error) {
      setMessage(describeAuthError(error));
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void run(() => signInWithEmail(email, password));
  }

  return (
    <main className="auth-card">
      <Logo background="white" />
      <h1>TMU Orchestra Cabinet</h1>
      <p>Sign in with the email address an admin added for you.</p>
      {!isConfigured && (
        <p role="alert">Sign-in is not set up for this copy of the app yet. Ask the app owner.</p>
      )}
      {message && <p role="alert">{message}</p>}
      <button
        type="button"
        className="button"
        disabled={busy}
        onClick={() => void run(signInWithGoogle)}
      >
        Sign in with Google
      </button>
      <form onSubmit={onSubmit}>
        <p>
          <label htmlFor="signin-email">Email</label>
          <br />
          <input
            id="signin-email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </p>
        <p>
          <label htmlFor="signin-password">Password</label>
          <br />
          <input
            id="signin-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </p>
        <button type="submit" className="button" disabled={busy}>
          Sign in
        </button>
      </form>
    </main>
  );
}
