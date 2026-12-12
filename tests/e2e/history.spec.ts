import { expect, test } from '@playwright/test';
import { allowlist, signIn } from './helpers';

const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/tmuorchestra/databases/(default)/documents';
const OWNER = { 'content-type': 'application/json', authorization: 'Bearer owner' };
const EMAIL = 'history-editor@example.com';

const str = (stringValue: string) => ({ stringValue });
// A whole valid person: reverting writes the old version back through the shape rules (T-155).
const person = (displayName: string) => ({
  fields: {
    firstName: str('Anna'),
    lastName: str('Lee'),
    displayName: str(displayName),
    status: str('student'),
    primaryInstrument: str('Violin'),
    active: { booleanValue: true },
  },
});

// The emulator's "owner" token bypasses the rules, as the Admin SDK would.
async function put(path: string, body: object) {
  const response = await fetch(`${FIRESTORE}/${path}`, {
    method: 'PATCH',
    headers: OWNER,
    body: JSON.stringify(body),
  });
  expect(response.ok).toBe(true);
}

test.describe('history screen', () => {
  test.beforeAll(async () => {
    await allowlist(EMAIL, 'editor');
    await put('people/e2e-ann', person('Anna Lee'));
    await put('history/e2e-h1', {
      fields: {
        collection: str('people'),
        recordId: str('e2e-ann'),
        editorEmail: str('kim@example.com'),
        at: { timestampValue: '2026-12-11T20:30:00Z' },
        previous: { mapValue: person('Ann Lee') },
        next: { mapValue: person('Anna Lee') },
      },
    });
  });

  test('an editor sees a change, reverts it, and the revert is logged', async ({ page }) => {
    await signIn(page, EMAIL);
    await page.getByRole('link', { name: 'History' }).click();
    await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();

    await page.getByLabel('Collection').selectOption('people');
    // The seed also fills History (T-157), so narrow to this test's editor.
    await page.getByLabel('Editor email').fill('kim@example.com');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    const first = page.locator('.history-entry').filter({ hasText: 'kim@example.com' });
    await expect(first).toContainText('Dec 11, 2026, 12:30 PM');
    await expect(first).toContainText('Ann Lee');

    await first.getByRole('button', { name: /Revert/ }).click();
    await expect(page.getByRole('status')).toContainText('Reverted');
    await page.getByLabel('Editor email').fill('');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page.locator('.history-entry').first()).toContainText(EMAIL);

    const record = await fetch(`${FIRESTORE}/people/e2e-ann`, { headers: OWNER });
    const body = (await record.json()) as { fields: { displayName: { stringValue: string } } };
    expect(body.fields.displayName.stringValue).toBe('Ann Lee');
  });
});
