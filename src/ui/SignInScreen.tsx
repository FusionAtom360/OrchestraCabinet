import { useState } from 'react';
import { describeAuthError, isConfigured, signInWithGoogle } from '../data';
import { Logo } from './Logo';

export function SignInScreen() {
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

  return (
    <main className="auth-card">
      <Logo background="white" />
      <h1>TMU Orchestra Cabinet</h1>
      <p>Sign in with the Google account for the email address an admin added for you.</p>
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
    </main>
  );
}
