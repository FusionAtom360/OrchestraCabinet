import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { allowlist, signIn } from './helpers';

const EMAIL = 'calendar-editor@example.com';

// The seed has events from Oct 2026 to Apr 2027; this test adds one in a month the seed leaves
// empty (Aug 2027) so it can use the app's own month buttons from a known place.
test.beforeAll(async () => {
  await allowlist(EMAIL, 'editor');
});

test('add an event, see it after a reload with its history entry, and download it as .ics', async ({
  page,
}) => {
  await signIn(page, EMAIL);
  await page.getByRole('link', { name: 'Calendar' }).click();
  await expect(page.getByRole('heading', { name: 'Calendar', level: 1 })).toBeVisible();

  await page.getByLabel('Type').selectOption('sectional');
  await page.getByLabel('Date').fill('2027-08-10');
  await page.getByLabel('Time (Pacific)').fill('18:30');
  await page.getByLabel('Description').fill('E2E calendar sectional');
  await page.getByRole('button', { name: 'Add event' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved.');

  // It shows in August 2027, not in the month the screen opened on.
  for (let i = 0; i < 40; i++) {
    if ((await page.getByRole('heading', { name: 'August 2027' }).count()) > 0) break;
    await page.getByRole('button', { name: 'Next month' }).click();
  }
  const chip = page.getByRole('button', { name: /E2E calendar sectional/ });
  await expect(chip).toBeVisible();
  await expect(chip).toContainText('6:30 PM');

  await page.reload();
  for (let i = 0; i < 40; i++) {
    if ((await page.getByRole('heading', { name: 'August 2027' }).count()) > 0) break;
    await page.getByRole('button', { name: 'Next month' }).click();
  }
  await expect(page.getByRole('button', { name: /E2E calendar sectional/ })).toBeVisible();

  // The .ics carries the instant that is 6:30 PM Pacific (PDT, UTC-7): 01:30 UTC on Aug 11.
  await page.getByRole('button', { name: /E2E calendar sectional/ }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Add to Outlook' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('sectional-2027-08-10.ics');
  const text = readFileSync((await download.path())!, 'utf8');
  expect(text).toContain('BEGIN:VCALENDAR\r\n');
  expect(text).toContain('DTSTART:20270811T013000Z');
  expect(text).toContain('SUMMARY:Sectional: E2E calendar sectional');

  await page.getByRole('link', { name: 'History' }).click();
  await page.getByLabel('Collection').selectOption('events');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(
    page.locator('.history-entry').filter({ hasText: 'E2E calendar sectional' }),
  ).toHaveCount(1);
});

test('a whole seeded concert downloads every one of its events', async ({ page }) => {
  await signIn(page, EMAIL);
  await page.getByRole('link', { name: 'Calendar' }).click();
  await page.getByLabel('Whole concert').selectOption({ label: 'Placeholder Fall Concert' });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Add whole concert to Outlook' }).click(),
  ]);
  const text = readFileSync((await download.path())!, 'utf8');
  expect(text.match(/BEGIN:VEVENT/g)?.length).toBe(5);
});
