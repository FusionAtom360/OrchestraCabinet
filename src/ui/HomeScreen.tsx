import type { AppUser } from '../core';
import { signOutUser } from '../data';

export function HomeScreen({ user }: { user: AppUser }) {
  return (
    <main>
      <h1>Home</h1>
      <p>
        Signed in as <strong>{user.email}</strong> ({user.role}).
      </p>
      <button type="button" onClick={() => void signOutUser()}>
        Sign out
      </button>
    </main>
  );
}
