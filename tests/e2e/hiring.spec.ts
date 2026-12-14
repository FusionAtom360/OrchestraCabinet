import { expect, test } from '@playwright/test';
import { buildChairs, DEV_ADMIN } from '../../fixtures/dummy';
import { allowlist, signIn } from './helpers';

// T-209. Run against the seeded emulators (test:e2e seeds first).
test.beforeAll(async () => {
  await allowlist(DEV_ADMIN.email, 'admin');
});

test('emptying two chairs lists exactly those two on Hiring needs', async ({ page }) => {
  await signIn(page, DEV_ADMIN.email);
  const title = `E2E Hiring ${Date.now()}`;
  await page.getByRole('link', { name: 'Concerts' }).click();
  await page.getByRole('button', { name: 'Add concert' }).click();
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Semester').fill('Fall 2027');
  await page.getByLabel('Venue').fill('E2E Hall');
  await page.getByLabel('Concert date').fill('2027-03-13');
  await page.getByLabel('Concert time (Pacific)').fill('19:30');
  await page.getByRole('button', { name: 'Save concert' }).click();
  await expect(page.getByText(`Saved ${title}.`)).toBeVisible();

  await page.getByRole('link', { name: 'Seating' }).click();
  await page.getByLabel('Concert').selectOption({ label: title });
  await page.getByLabel('Copy seating from').selectOption({ label: 'Placeholder Fall Concert' });
  await page.getByRole('button', { name: 'Copy seating' }).click();
  const chairs = buildChairs().filter((c) => c.concertId === 'dummy-concert-1');
  await expect(page.getByText(`Copied ${chairs.length} chairs.`)).toBeVisible({ timeout: 30_000 });

  const seated = chairs.filter((c) => c.data.personId);
  const [first, second] = [
    seated.find((c) => c.data.section === 'Horn')!,
    seated.find((c) => c.data.section === 'Violin I')!,
  ];
  for (const c of [first, second]) {
    await page.getByLabel(`Person for ${c.data.label}`, { exact: true }).selectOption('');
    await expect(page.getByText(`${c.data.label} is now empty.`)).toBeVisible();
  }

  await page.getByRole('link', { name: 'Hiring needs' }).click();
  await expect(page.getByRole('heading', { name: 'Hiring needs', level: 1 })).toBeVisible();
  await page.getByLabel('Concert').selectOption({ label: title });
  await expect(page.getByText('2 chairs need a person.')).toBeVisible();
  await expect(page.locator('ul[aria-label$="open chairs"] li')).toHaveText([
    second.data.label,
    first.data.label,
  ]);
});
