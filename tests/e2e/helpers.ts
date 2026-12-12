import { expect, type Page } from '@playwright/test';

export const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/tmuorchestra/databases/(default)/documents';

// "Bearer owner" bypasses the rules in the emulator, as the Admin SDK would.
export async function allowlist(email: string, role: 'admin' | 'editor') {
  const response = await fetch(`${FIRESTORE}/users?documentId=${encodeURIComponent(email)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer owner' },
    body: JSON.stringify({
      fields: { email: { stringValue: email }, role: { stringValue: role } },
    }),
  });
  if (!response.ok) expect(await response.text()).toContain('ALREADY_EXISTS');
}

// Signs in through the Auth emulator's Google pop-up, which always reports a verified email.
export async function signIn(page: Page, email: string) {
  await page.goto('/');
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: 'Sign in with Google' }).click(),
  ]);
  await popup.waitForLoadState();
  await popup.getByText('Add new account').click();
  await popup.locator('#email-input').fill(email);
  await popup.locator('#sign-in').click();
}

// Marks an existing emulator account unverified, as an Email/Password sign-up made by a stranger
// would be. "Bearer owner" is the emulator's admin token.
export async function markUnverified(email: string) {
  const headers = { 'content-type': 'application/json', authorization: 'Bearer owner' };
  const base = `${AUTH.replace('/v1', '')}/v1/projects/tmuorchestra`;
  const found = await fetch(`${base}/accounts:lookup`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email: [email] }),
  });
  const localId = ((await found.json()) as { users: { localId: string }[] }).users[0]!.localId;
  const response = await fetch(`${base}/accounts:update`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ localId, emailVerified: false }),
  });
  expect(response.ok).toBe(true);
}
