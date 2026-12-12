import { expect, test } from '@playwright/test';
import { buildConcerts, buildPeople, buildPieces, DEV_ADMIN } from '../../fixtures/dummy';
import { allowlist, signIn } from './helpers';

// T-157. Run after `pnpm seed` (test:e2e does this). With the emulator empty, the dev admin is
// not on the allowlist and none of these entries exist, so every test here fails.
// People, Library and Concerts are still placeholders, so History is the one screen that shows
// seeded records (T-107). T-201, T-203 and T-204 prove the same on their own screens.

// The seed puts the dev admin on the allowlist, but admin.spec.ts deletes every other allowlisted
// user to test the last-admin rule. Restore the entry so this file does not depend on file order.
// It adds no History entries, so with an empty emulator the tests below still fail.
test.beforeAll(async () => {
  await allowlist(DEV_ADMIN.email, 'admin');
});

async function openHistory(page: import('@playwright/test').Page, collection: string) {
  await signIn(page, DEV_ADMIN.email);
  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
  await page.getByLabel('Collection').selectOption(collection);
  await page.getByRole('button', { name: 'Apply filters' }).click();
}

test('the dev admin signs in and sees every seeded piece on History', async ({ page }) => {
  await openHistory(page, 'pieces');
  for (const piece of buildPieces()) {
    await expect(page.locator('.history-entry').filter({ hasText: piece.data.title })).toHaveCount(
      1,
    );
  }
});

test('the dev admin sees every seeded concert on History', async ({ page }) => {
  await openHistory(page, 'concerts');
  for (const concert of buildConcerts()) {
    await expect(
      page.locator('.history-entry').filter({ hasText: concert.data.title }),
    ).toHaveCount(1);
  }
});

test('the dev admin sees all 60 seeded people on History', async ({ page }) => {
  const people = buildPeople();
  expect(people).toHaveLength(60);
  await openHistory(page, 'people');
  // Other tests add people entries of their own; the seed's are the dev admin's.
  await page.getByLabel('Editor email').fill(DEV_ADMIN.email);
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.locator('.history-entry')).toHaveCount(50);
  await page.getByRole('button', { name: /Show 50 more/ }).click();
  await expect(page.locator('.history-entry')).toHaveCount(60);
  for (const person of [people[0]!, people[59]!]) {
    await expect(
      page.locator('.history-entry').filter({ hasText: person.data.displayName }),
    ).toHaveCount(1);
  }
});
