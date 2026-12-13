import { expect, test } from '@playwright/test';
import { buildParts, buildPieces, DEV_ADMIN } from '../../fixtures/dummy';
import { allowlist, signIn } from './helpers';

// T-203. Run against the seeded emulators (test:e2e seeds first).
test.beforeAll(async () => {
  await allowlist(DEV_ADMIN.email, 'admin');
});

async function openLibrary(page: import('@playwright/test').Page) {
  await signIn(page, DEV_ADMIN.email);
  await page.getByRole('link', { name: 'Library' }).click();
  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();
}

test('the seeded pieces and their parts appear after pnpm seed', async ({ page }) => {
  await openLibrary(page);
  const pieces = buildPieces();
  for (const piece of pieces) {
    await expect(page.getByRole('button', { name: piece.data.title, exact: true })).toBeVisible();
  }
  const first = pieces[0]!;
  await page.getByRole('button', { name: first.data.title, exact: true }).click();
  const parts = buildParts().filter((p) => p.pieceId === first.id);
  await expect(
    page.locator('tbody tr').filter({ hasText: parts[0]!.data.name }).first(),
  ).toBeVisible();
  const missing = parts.filter((p) => !p.data.oneDriveLink).length;
  if (missing > 0) {
    await expect(page.getByRole('status').filter({ hasText: 'no link yet' })).toBeVisible();
  }
});

test('the piece list filters by composer', async ({ page }) => {
  await openLibrary(page);
  await page.getByLabel('Filter by composer').fill('tchaikovsky');
  await expect(page.getByRole('button', { name: 'Capriccio Italien, Op. 45' })).toBeVisible();
  await expect(page.getByRole('button', { name: /New World/ })).toHaveCount(0);
});

test('pasting 20 rows creates 20 parts, and a bad link is rejected', async ({ page }) => {
  await openLibrary(page);
  await page.getByRole('button', { name: 'Add piece' }).click();
  const title = `E2E Piece ${Date.now()}`;
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Composer', { exact: true }).fill('E2E Composer');
  await page.getByRole('button', { name: 'Save piece' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();

  const bad = ['Horn 1\thttps://example.org/h1', 'Horn 2\thttp://example.org/h2'].join('\n');
  await page.getByLabel(/Paste parts/).fill(bad);
  await page.getByRole('button', { name: 'Add pasted parts' }).click();
  await expect(page.getByText('Row 2: The link must start with https://.')).toBeVisible();
  await expect(page.locator('tbody tr').filter({ hasText: 'Horn 1' })).toHaveCount(0);

  const rows = Array.from(
    { length: 20 },
    (_, i) => `Violin ${i + 1}\thttps://example.org/v${i + 1}`,
  );
  await page.getByLabel(/Paste parts/).fill(rows.join('\n'));
  await page.getByRole('button', { name: 'Add pasted parts' }).click();
  await expect(page.getByText('Added 20 parts.')).toBeVisible({ timeout: 40_000 });
  await expect(
    page.getByRole('table', { name: `Parts of ${title}` }).locator('tbody tr'),
  ).toHaveCount(20);

  await page.reload();
  await page.getByLabel('Filter by composer').fill('E2E Composer');
  await page.getByRole('button', { name: title }).click();
  await expect(
    page.getByRole('table', { name: `Parts of ${title}` }).locator('tbody tr'),
  ).toHaveCount(20);
});
