import { expect, test } from '@playwright/test';
import { DEV_ADMIN } from '../../fixtures/dummy';
import { allowlist, signIn } from './helpers';

// T-208. Run against the seeded emulators (test:e2e seeds first).
test.beforeAll(async () => {
  await allowlist(DEV_ADMIN.email, 'admin');
});

test('the seeded concert lists folders, and clicking a part opens its OneDrive link', async ({
  page,
  context,
}) => {
  await context.route('https://example.org/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: 'part file' }),
  );
  await signIn(page, DEV_ADMIN.email);
  await page.getByRole('link', { name: 'Folder print list' }).click();
  await expect(page.getByRole('heading', { name: 'Folder print list', level: 1 })).toBeVisible();
  await page.getByLabel('Concert').selectOption({ label: 'Placeholder Fall Concert' });

  const row = page.getByRole('row', { name: /^Horn 1 \(.*\) Overture to The Marriage of Figaro/ });
  await expect(row).toBeVisible();
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    row.getByRole('link', { name: /Horn 1/ }).click(),
  ]);
  await popup.waitForLoadState();
  expect(popup.url()).toMatch(/^https:\/\/example\.org\/parts\/.+\/horn-1$/);

  await page.getByLabel('Show').selectOption('By part');
  await expect(page.getByRole('columnheader', { name: 'Professional' })).toBeVisible();
});

test('the checklist PDF downloads', async ({ page }) => {
  await signIn(page, DEV_ADMIN.email);
  await page.getByRole('link', { name: 'Folder print list' }).click();
  await page.getByLabel('Concert').selectOption({ label: 'Placeholder Fall Concert' });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download checklist PDF' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('folder-print-list-Placeholder-Fall-Concert.pdf');
});
