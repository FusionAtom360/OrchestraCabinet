import { z } from 'zod';
import type { AppUser, UserRole } from './schemas';

const emailSchema = z.email();

/** A trimmed, lower-case address, or null when the text is not an email address. */
export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return emailSchema.safeParse(email).success ? email : null;
}

const adminCount = (users: readonly AppUser[]) => users.filter((u) => u.role === 'admin').length;

const LAST_ADMIN = 'This is the last admin. Make someone else an admin first.';
const YOURSELF = 'You cannot remove or demote yourself. Ask another admin.';

/** Why the caller may not remove this user, or null when removal is fine. */
export function removalBlocker(
  users: readonly AppUser[],
  target: string,
  caller: string,
): string | null {
  const user = users.find((u) => u.email === target);
  if (user?.role === 'admin' && adminCount(users) <= 1) return LAST_ADMIN;
  if (target === caller) return YOURSELF;
  return null;
}

/** Why the caller may not give this user that role, or null when the change is fine. */
export function roleChangeBlocker(
  users: readonly AppUser[],
  target: string,
  role: UserRole,
  caller: string,
): string | null {
  const user = users.find((u) => u.email === target);
  if (!user || user.role === role) return null;
  if (user.role === 'admin' && adminCount(users) <= 1) return LAST_ADMIN;
  if (target === caller) return YOURSELF;
  return null;
}
