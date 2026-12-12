import { expect, test } from '@playwright/test';

const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/tmuorchestra/databases/(default)/documents';
const PASSWORD = 'correct-horse-9';

async function createAccount(email: string) {
  const response = await fetch(`${AUTH}/accounts:signUp?key=demo-api-key`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  });
  expect(response.ok).toBe(true);
}

// "Bearer owner" bypasses the rules in the emulator, as the Admin SDK would.
async function allowlist(email: string, role: 'admin' | 'editor') {
  const response = await fetch(`${FIRESTORE}/users?documentId=${encodeURIComponent(email)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer owner' },
    body: JSON.stringify({
      fields: { email: { stringValue: email }, role: { stringValue: role } },
    }),
  });
  expect(response.ok).toBe(true);
}

async function signIn(page: import('@playwright/test').Page, email: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('an allowlisted editor signs in and lands on the home screen', async ({ page }) => {
  await createAccount('editor@example.com');
  await allowlist('editor@example.com', 'editor');
  await signIn(page, 'editor@example.com');
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  await expect(page.getByText('editor@example.com')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
});

test('a signed-in user who is not on the allowlist is told to ask an admin', async ({ page }) => {
  await createAccount('stranger@example.com');
  await signIn(page, 'stranger@example.com');
  await expect(page.getByRole('alert')).toContainText('not on the access list');
  await expect(page.getByRole('heading', { name: 'Home' })).toHaveCount(0);
});

test('a wrong password shows a plain message', async ({ page }) => {
  await createAccount('typo@example.com');
  await page.goto('/');
  await page.getByLabel('Email').fill('typo@example.com');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('email or password is not right');
});
