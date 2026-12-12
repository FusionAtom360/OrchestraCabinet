import { expect, test } from '@playwright/test';
import { allowlist, createAccount, signIn } from './helpers';

const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/tmuorchestra/databases/(default)/documents';
const OWNER = { 'content-type': 'application/json', authorization: 'Bearer owner' };
const ADMIN = 'admin-screen@example.com';
const NEW_EDITOR = 'brand-new-editor@example.com';
const EDITOR = 'admin-screen-editor@example.com';

// The emulator's "owner" token bypasses the rules, as the CLI's token does in production.
async function onlyAdmin(keep: string) {
  const list = await fetch(`${FIRESTORE}/users?pageSize=300`, { headers: OWNER });
  const body = (await list.json()) as { documents?: { name: string }[] };
  for (const d of body.documents ?? []) {
    if (!d.name.endsWith(`/users/${keep}`)) {
      await fetch(`http://127.0.0.1:8080/v1/${d.name}`, { method: 'DELETE', headers: OWNER });
    }
  }
}

test.describe('user management', () => {
  test.beforeAll(async () => {
    for (const email of [ADMIN, NEW_EDITOR, EDITOR]) await createAccount(email);
    await allowlist(ADMIN, 'admin');
    await allowlist(EDITOR, 'editor');
  });

  test('an admin adds an editor who can then sign in', async ({ page, browser }) => {
    await signIn(page, ADMIN);
    await page.getByRole('link', { name: 'Admin' }).click();
    await page.getByLabel('Email address').fill(NEW_EDITOR);
    await page.getByLabel('Role', { exact: true }).selectOption('editor');
    await page.getByRole('button', { name: 'Add user' }).click();
    await expect(page.getByRole('status')).toContainText(NEW_EDITOR);
    await expect(page.getByLabel(`Role for ${NEW_EDITOR}`)).toHaveValue('editor');

    const other = await (await browser.newContext()).newPage();
    await signIn(other, NEW_EDITOR);
    await expect(other.getByRole('link', { name: 'People' })).toBeVisible();
    await expect(other.getByRole('link', { name: 'Admin' })).toHaveCount(0);
    await other.close();
  });

  test('an editor cannot open the Admin screen', async ({ page }) => {
    await signIn(page, EDITOR);
    await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
    await page.goto('/#/admin');
    await expect(page.getByRole('main')).toContainText(/only admins/i);
    await expect(page.getByLabel('Email address')).toHaveCount(0);
  });

  test('removing the last admin is refused', async ({ page }) => {
    await onlyAdmin(ADMIN);
    await signIn(page, ADMIN);
    await page.getByRole('link', { name: 'Admin' }).click();
    await page.getByRole('button', { name: `Remove ${ADMIN}` }).click();
    await expect(page.getByRole('alert')).toContainText(/last admin/i);
    await expect(page.getByRole('button', { name: `Remove ${ADMIN}` })).toBeVisible();
  });
});
