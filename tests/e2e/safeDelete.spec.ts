import { expect, test } from '@playwright/test';
import { buildChairs, buildPeople, buildPieces, DEV_ADMIN } from '../../fixtures/dummy';
import { allowlist, signIn } from './helpers';

// T-211. Run against the seeded emulators (test:e2e seeds first).
test.beforeAll(async () => {
  await allowlist(DEV_ADMIN.email, 'admin');
  await allowlist(EDITOR, 'editor');
});

// A separate editor keeps this spec's people entries out of the dev admin's seeded History count.
const EDITOR = 'e2e-safedelete@example.com';

test('a piece in a concert program cannot be deleted; an unused one can', async ({ page }) => {
  await signIn(page, DEV_ADMIN.email);
  await page.getByRole('link', { name: 'Library' }).click();
  const used = buildPieces().find((p) => p.id === 'dummy-piece-1')!;
  await page.getByRole('button', { name: used.data.title, exact: true }).click();
  await page.getByRole('button', { name: 'Delete piece' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('cannot be deleted');
  await expect(alert).toContainText('Placeholder Fall Concert: in the program');
  await expect(alert).toContainText('Mark it inactive instead');
  await page.reload();
  await expect(page.getByRole('button', { name: used.data.title, exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Add piece' }).click();
  const title = `E2E Unused ${Date.now()}`;
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Composer', { exact: true }).fill('E2E Composer');
  await page.getByRole('button', { name: 'Save piece' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.getByRole('button', { name: 'Delete piece' }).click();
  await expect(page.getByText(`Deleted ${title}.`)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: title, exact: true })).toHaveCount(0);
});

test('a seated person cannot be deleted, and an inactive person leaves the seating picker', async ({
  page,
}) => {
  await signIn(page, EDITOR);
  await page.getByRole('link', { name: 'People' }).click();
  const seated = buildPeople().find(
    (p) => p.id === buildChairs().find((c) => c.concertId === 'dummy-concert-1')!.data.personId,
  )!;
  await page.getByRole('button', { name: `Delete ${seated.data.displayName}` }).click();
  await expect(page.getByRole('alert')).toContainText('Placeholder Fall Concert: seated in');

  // An unused, inactive-able person: add one, mark inactive, check the Seating picker.
  const name = `Zed${Date.now() % 100000}`;
  await page.locator('#new-first').fill(name);
  await page.locator('#new-last').fill('Pickertest');
  await page.locator('#new-instrument').fill('Horn');
  await page.getByRole('button', { name: 'Add person' }).click();
  const display = `${name} Pickertest`;
  await expect(page.getByText(`Added ${display}.`)).toBeVisible();

  await page.getByRole('link', { name: 'Seating' }).click();
  await page.getByLabel('Concert').selectOption({ label: 'Placeholder Fall Concert' });
  const picker = page.getByLabel(/^Person for /).first();
  await expect(picker.locator('option', { hasText: display })).toHaveCount(1);

  await page.getByRole('link', { name: 'People' }).click();
  await page.getByLabel(`Active: ${display}`).click();
  await expect(page.getByText(`Saved ${display}.`)).toBeVisible();

  await page.getByRole('link', { name: 'Seating' }).click();
  await page.getByLabel('Concert').selectOption({ label: 'Placeholder Fall Concert' });
  await expect(page.getByLabel(/^Person for /).first()).toBeVisible({ timeout: 20_000 });
  await expect(
    page
      .getByLabel(/^Person for /)
      .first()
      .locator('option', { hasText: display }),
  ).toHaveCount(0);

  await page.getByRole('link', { name: 'People' }).click();
  await page.getByLabel('Show inactive people').check();
  await page.getByRole('button', { name: `Delete ${display}` }).click();
  await expect(page.getByText(`Deleted ${display}.`)).toBeVisible();
});
