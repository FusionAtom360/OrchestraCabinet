import { signOutUser } from '../data';

export function NoAccessScreen({ email, failed }: { email: string; failed: boolean }) {
  return (
    <main>
      <h1>TMU Orchestra Cabinet</h1>
      <p role="alert">
        {failed
          ? `We could not check whether ${email} has access. Check your connection and reload the page.`
          : `${email} is not on the access list. Ask an admin to add it, then sign in again.`}
      </p>
      <button type="button" onClick={() => void signOutUser()}>
        Sign out
      </button>
    </main>
  );
}
