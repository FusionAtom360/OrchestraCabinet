import { userSchema, type AppUser } from '../core';

export type SessionState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'unverified'; email: string }
  | { status: 'denied'; email: string }
  | { status: 'error'; email: string }
  | { status: 'ready'; user: AppUser };

// Turns the signed-in email and the allowlist lookup into a session state. Not being on the
// allowlist, being refused by the rules and a malformed record all mean "denied".
export async function resolveSession(
  email: string | null,
  emailVerified: boolean,
  readUser: (email: string) => Promise<unknown>,
): Promise<SessionState> {
  if (email === null) return { status: 'signedOut' };
  const key = email.toLowerCase();
  if (!emailVerified) return { status: 'unverified', email: key };
  try {
    const data = await readUser(key);
    const parsed = userSchema.safeParse(data);
    return parsed.success
      ? { status: 'ready', user: parsed.data }
      : { status: 'denied', email: key };
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : '';
    return code === 'permission-denied'
      ? { status: 'denied', email: key }
      : { status: 'error', email: key };
  }
}
