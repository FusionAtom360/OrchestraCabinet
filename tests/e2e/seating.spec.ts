import { expect, test, type Page } from '@playwright/test';
import { buildChairs, buildPeople, DEV_ADMIN } from '../../fixtures/dummy';
import { allowlist, signIn } from './helpers';

// T-205. Run against the seeded emulators (test:e2e seeds first).
test.beforeAll(async () => {
  await allowlist(DEV_ADMIN.email, 'admin');
});

const FALL = 'Placeholder Fall Concert';

async function openSeating(page: Page) {
  await signIn(page, DEV_ADMIN.email);
  await page.getByRole('link', { name: 'Seating' }).click();
  await expect(page.getByRole('heading', { name: 'Seating', level: 1 })).toBeVisible();
}

async function newConcert(page: Page): Promise<string> {
  const title = `E2E Seating ${Date.now()}`;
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
  return title;
}

test('the seeded fall concert shows its chairs by section', async ({ page }) => {
  await openSeating(page);
  await page.getByLabel('Concert').selectOption({ label: FALL });
  const chairs = buildChairs().filter((c) => c.concertId === 'dummy-concert-1');
  await expect(
    page.getByRole('heading', { name: 'Violin I', level: 2, exact: true }),
  ).toBeVisible();
  for (const chair of chairs) {
    await expect(
      page.getByRole('rowheader', { name: chair.data.label, exact: true }),
    ).toBeVisible();
  }
});

test('copying seating reproduces every chair and persists after reload', async ({ page }) => {
  await openSeating(page);
  const title = await newConcert(page);
  await page.getByLabel('Concert').selectOption({ label: title });
  await page.getByLabel('Copy seating from').selectOption({ label: FALL });
  await page.getByRole('button', { name: 'Copy seating' }).click();
  const chairs = buildChairs().filter((c) => c.concertId === 'dummy-concert-1');
  await expect(page.getByText(`Copied ${chairs.length} chairs.`)).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await page.getByLabel('Concert').selectOption({ label: title });
  await expect(
    page.getByRole('heading', { name: 'Violin I', level: 2, exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('rowheader')).toHaveCount(chairs.length);
  const people = buildPeople();
  const seated = chairs.find((c) => c.data.personId)!;
  const name = people.find((p) => p.id === seated.data.personId)!.data.displayName;
  await expect(
    page.getByLabel(`Person for ${seated.data.label}`, { exact: true }).locator('option:checked'),
  ).toContainText(name);
});

test('one person cannot take two chairs, and a chair can be left empty', async ({ page }) => {
  await openSeating(page);
  const title = await newConcert(page);
  await page.getByLabel('Concert').selectOption({ label: title });
  await page.getByLabel('Section').fill('Horn');
  await page.getByRole('button', { name: 'Add chair' }).click();
  await expect(page.getByText('Added Horn 1.')).toBeVisible();
  await page.getByLabel('Section').fill('Horn');
  await page.getByRole('button', { name: 'Add chair' }).click();
  await expect(page.getByText('Added Horn 2.')).toBeVisible();

  const first = page.getByLabel('Person for Horn 1');
  const person = buildPeople().find((p) => p.data.active && p.data.status === 'student')!;
  const option = `${person.data.displayName} (${person.data.primaryInstrument})`;
  await first.selectOption({ label: option });
  await expect(page.getByText(`Seated ${person.data.displayName} in Horn 1.`)).toBeVisible();
  await page.getByLabel('Person for Horn 2').selectOption({ label: option });
  await expect(page.getByRole('alert')).toHaveText('That person already sits in Horn 1.');
  await expect(page.getByLabel('Person for Horn 2')).toHaveValue('');

  await page.reload();
  await page.getByLabel('Concert').selectOption({ label: title });
  await expect(page.getByLabel('Person for Horn 1').locator('option:checked')).toContainText(
    person.data.displayName,
  );
  await expect(page.getByLabel('Person for Horn 2')).toHaveValue('');
});
