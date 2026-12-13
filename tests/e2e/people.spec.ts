import { expect, test } from '@playwright/test';
import { buildPeople, DEV_ADMIN } from '../../fixtures/dummy';
import { allowlist, signIn } from './helpers';

// T-201. Run after `pnpm seed` (test:e2e does this).
const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/tmuorchestra/databases/(default)/documents';
const OWNER = { 'content-type': 'application/json', authorization: 'Bearer owner' };
const EDITOR = 'people-editor@example.com';
const str = (stringValue: string) => ({ stringValue });

test.beforeAll(async () => {
  await allowlist(EDITOR, 'editor');
  await allowlist(DEV_ADMIN.email, 'admin');
});

async function openPeople(page: import('@playwright/test').Page, email = EDITOR) {
  await signIn(page, email);
  await page.getByRole('link', { name: 'People' }).click();
  await expect(page.getByRole('heading', { name: 'People' })).toBeVisible();
}

test('an editor edits a cell, reloads, and sees the change and its history entry', async ({
  page,
}) => {
  await openPeople(page);
  await page.getByLabel('First name', { exact: true }).fill('Edie');
  await page.getByLabel('Last name', { exact: true }).fill('Grid');
  await page.getByLabel('Instrument', { exact: true }).fill('Harp');
  await page.getByRole('button', { name: 'Add person' }).click();
  await expect(page.getByRole('status')).toContainText('Added Edie Grid');

  const cell = page.getByLabel('Primary instrument for Edie Grid');
  await cell.fill('Celesta');
  await cell.press('Tab');
  await expect(page.getByRole('status')).toContainText('Saved Edie Grid');

  await page.reload();
  await expect(page.getByLabel('Primary instrument for Edie Grid')).toHaveValue('Celesta');

  await page.getByRole('link', { name: 'History' }).click();
  await page.getByLabel('Collection').selectOption('people');
  await page.getByLabel('Editor email').fill(EDITOR);
  await page.getByRole('button', { name: 'Apply filters' }).click();
  const entries = page.locator('.history-entry').filter({ hasText: 'Edie Grid' });
  await expect(entries).toHaveCount(2);
  await expect(entries.first()).toContainText('Celesta');
});

test('filtering by professional shows only professionals', async ({ page }) => {
  await openPeople(page);
  await page.getByLabel('Filter by status').selectOption('professional');
  const expected = buildPeople().filter(
    (p) => p.data.status === 'professional' && p.data.active,
  ).length;
  expect(expected).toBeGreaterThan(0);
  const statuses = page.getByLabel(/^Status for /);
  await expect(statuses).toHaveCount(expected);
  for (const s of await statuses.all()) await expect(s).toHaveValue('professional');
});

test('the seeded people appear after pnpm seed', async ({ page }) => {
  await openPeople(page);
  await page.getByLabel('Show inactive people').check();
  const people = buildPeople();
  for (const p of [people[0]!, people[59]!]) {
    await expect(page.getByLabel(`Display name for ${p.data.displayName}`)).toHaveCount(1);
  }
  await expect(page.getByText(/^Showing \d+ of \d+ people\.$/)).toBeVisible();
});

test('the grid shows 200 more people without lag (time recorded)', async ({ page }) => {
  await Promise.all(
    Array.from({ length: 200 }, (_, i) =>
      fetch(`${FIRESTORE}/people/bulk-${i}`, {
        method: 'PATCH',
        headers: OWNER,
        body: JSON.stringify({
          fields: {
            firstName: str('Bulk'),
            lastName: str(`Person${i}`),
            displayName: str(`Bulk Person${String(i).padStart(3, '0')}`),
            status: str('student'),
            primaryInstrument: str('Violin'),
            active: { booleanValue: true },
          },
        }),
      }).then((r) => expect(r.ok).toBe(true)),
    ),
  );
  await signIn(page, EDITOR);
  const start = Date.now();
  await page.getByRole('link', { name: 'People' }).click();
  await expect(page.getByLabel('Display name for Bulk Person199')).toBeVisible();
  const ms = Date.now() - start;
  const shown = await page.getByLabel(/^Display name for /).count();
  console.info(`PEOPLE_GRID_MS=${ms} rows=${shown}`);
  expect(shown).toBeGreaterThanOrEqual(260);
  expect(ms).toBeLessThan(3000);
});
