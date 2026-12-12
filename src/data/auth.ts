import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { getAuthInstance, getDb } from './firebase';
import { resolveSession, type SessionState } from './session';

async function readAllowlistEntry(email: string): Promise<unknown> {
  const snapshot = await getDoc(doc(getDb(), 'users', email));
  return snapshot.exists() ? snapshot.data() : null;
}

// Calls back with the session state whenever sign-in changes. One read of users/{email}
// per sign-in. Returns the unsubscribe function.
export function subscribeSession(onChange: (state: SessionState) => void): () => void {
  let latest = 0;
  return onAuthStateChanged(getAuthInstance(), (user) => {
    const ticket = ++latest;
    if (user) onChange({ status: 'loading' });
    void resolveSession(user?.email ?? null, readAllowlistEntry).then((state) => {
      if (ticket === latest) onChange(state);
    });
  });
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(getAuthInstance(), new GoogleAuthProvider());
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(getAuthInstance(), email.trim(), password);
}

export async function signOutUser(): Promise<void> {
  await signOut(getAuthInstance());
}
