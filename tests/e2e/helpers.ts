import { expect, type Page } from '@playwright/test';

export const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/tmuorchestra/databases/(default)/documents';
export const PASSWORD = 'correct-horse-9';

export async function createAccount(email: string) {
  const response = await fetch(`${AUTH}/accounts:signUp?key=demo-api-key`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  });
  if (!response.ok) expect(await response.text()).toContain('EMAIL_EXISTS');
}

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

export async function signIn(page: Page, email: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
