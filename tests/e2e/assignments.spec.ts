import { expect, test, type Page } from '@playwright/test';
import { DEV_ADMIN } from '../../fixtures/dummy';
import { allowlist, signIn } from './helpers';

// T-206. Run against the seeded emulators (test:e2e seeds first). The seeded fall concert has
// Horn 1 and Horn 2 parts for Figaro and four horn chairs, so Horn 3 and Horn 4 start empty.
test.beforeAll(async () => {
  await allowlist(DEV_ADMIN.email, 'admin');
});

const FALL = 'Placeholder Fall Concert';
const PIECE = 'Overture to The Marriage of Figaro';

async function openFall(page: Page, first = false) {
  if (first) await signIn(page, DEV_ADMIN.email);
  await page.getByRole('link', { name: 'Assignments' }).click();
  await expect(page.getByRole('heading', { name: 'Part assignments', level: 1 })).toBeVisible();
  await page.getByLabel('Concert').selectOption({ label: FALL });
  await expect(page.getByLabel(`Part for Horn 1 in ${PIECE}`)).toBeVisible();
}

const cell = (page: Page, chair: string) => page.getByLabel(`Part for ${chair} in ${PIECE}`);
const chosen = (page: Page, chair: string) => cell(page, chair).locator('option:checked');

test('seeded assignments show, and a filled grid persists after reload', async ({ page }) => {
  await signIn(page, DEV_ADMIN.email);
  await openFall(page);
  await expect(chosen(page, 'Horn 1')).toHaveText('Horn 1');
  await expect(chosen(page, 'Horn 3')).toHaveText('None');

  // Give Horn 3 the Horn 2 part: the part is flagged as shared, and the copy count saves.
  await cell(page, 'Horn 3').selectOption({ label: 'Horn 2' });
  await expect(page.getByText('Saved Horn 3.')).toBeVisible();
  await expect(page.getByText('Also given to Horn 2').first()).toBeVisible();
  const copies = page.getByLabel(`Copies for Horn 3 in ${PIECE}`);
  await copies.fill('3');
  await copies.blur();
  await expect(page.getByText('Horn 3 now gets 3 copies.')).toBeVisible();

  // Fill down gives Horn 4 the same part and count.
  await page.getByRole('button', { name: `Fill down Horn 3 in ${PIECE}` }).click();
  await expect(page.getByText('Filled 1 chairs below Horn 3.')).toBeVisible();

  await page.reload();
  await openFall(page);
  await expect(chosen(page, 'Horn 3')).toHaveText('Horn 2');
  await expect(chosen(page, 'Horn 4')).toHaveText('Horn 2');
  await expect(page.getByLabel(`Copies for Horn 3 in ${PIECE}`)).toHaveValue('3');
  await expect(page.getByLabel(`Copies for Horn 4 in ${PIECE}`)).toHaveValue('3');

  // Leave the seeded data as it was.
  await cell(page, 'Horn 3').selectOption({ label: 'None' });
  await expect(page.getByText('Cleared Horn 3.')).toBeVisible();
  await cell(page, 'Horn 4').selectOption({ label: 'None' });
  await expect(page.getByText('Cleared Horn 4.')).toBeVisible();
  await page.reload();
  await openFall(page);
  await expect(chosen(page, 'Horn 3')).toHaveText('None');
  await expect(chosen(page, 'Horn 4')).toHaveText('None');
});

test('same as chair label restores the part named after the chair', async ({ page }) => {
  await signIn(page, DEV_ADMIN.email);
  await openFall(page);
  await cell(page, 'Horn 2').selectOption({ label: 'None' });
  await expect(page.getByText('Cleared Horn 2.')).toBeVisible();
  await page.getByRole('button', { name: 'Same as chair label for Horn 2' }).click();
  await expect(page.getByText(/Filled \d+ cells for Horn 2\./)).toBeVisible();
  await page.reload();
  await openFall(page);
  await expect(chosen(page, 'Horn 2')).toHaveText('Horn 2');
});
