import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import {
  normalizeEmail,
  removalBlocker,
  roleChangeBlocker,
  userSchema,
  type AppUser,
  type UserRole,
} from '../core';
import { getAuthInstance, getDb } from './firebase';

/** The allowlist is small; this bounds the read. */
export const USER_LIMIT = 200;

/** Everyone on the allowlist, by email. */
export async function listUsersFrom(db: Firestore): Promise<AppUser[]> {
  const snapshot = await getDocs(
    query(collection(db, 'users'), orderBy('email'), limit(USER_LIMIT)),
  );
  return snapshot.docs.flatMap((d) => {
    const parsed = userSchema.safeParse(d.data());
    return parsed.success ? [parsed.data] : [];
  });
}

/** Adds the address to the allowlist, or sets its role when it is already there. */
export async function addUserTo(db: Firestore, rawEmail: string, role: UserRole): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!email) throw new Error('Enter a valid email address.');
  await setDoc(doc(db, 'users', email), { email, role });
}

async function currentCaller(db: Firestore, caller?: string) {
  return { users: await listUsersFrom(db), caller: caller ?? '' };
}

/** Changes a role. Refuses to demote the last admin; the rules refuse a self-demotion too. */
export async function changeRoleTo(
  db: Firestore,
  email: string,
  role: UserRole,
  caller?: string,
): Promise<void> {
  const state = await currentCaller(db, caller);
  const blocker = roleChangeBlocker(state.users, email, role, state.caller);
  if (blocker) throw new Error(blocker);
  await setDoc(doc(db, 'users', email), { email, role });
}

/** Removes a user from the allowlist. Refuses to remove the last admin. */
export async function removeUserFrom(db: Firestore, email: string, caller?: string): Promise<void> {
  const state = await currentCaller(db, caller);
  const blocker = removalBlocker(state.users, email, state.caller);
  if (blocker) throw new Error(blocker);
  await deleteDoc(doc(db, 'users', email));
}

const me = () => getAuthInstance().currentUser?.email?.toLowerCase() ?? '';

export const listUsers = () => listUsersFrom(getDb());
export const addUser = (email: string, role: UserRole) => addUserTo(getDb(), email, role);
export const changeRole = (email: string, role: UserRole) =>
  changeRoleTo(getDb(), email, role, me());
export const removeUser = (email: string) => removeUserFrom(getDb(), email, me());
