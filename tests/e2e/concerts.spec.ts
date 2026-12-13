import { expect, test, type Page } from '@playwright/test';
import { buildConcerts, DEV_ADMIN } from '../../fixtures/dummy';
import { allowlist, signIn } from './helpers';

// T-204. Run against the seeded emulators (test:e2e seeds first).
test.beforeAll(async () => {
  await allowlist(DEV_ADMIN.email, 'admin');
});

async function openConcerts(page: Page) {
  await signIn(page, DEV_ADMIN.email);
  await page.getByRole('link', { name: 'Concerts' }).click();
  await expect(page.getByRole('heading', { name: 'Concerts', level: 1 })).toBeVisible();
}

const program = (page: Page) =>
  page
    .getByRole('list', { name: 'Program order' })
    .locator('li')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-title')));

test('the seeded concerts appear after pnpm seed, in Pacific time', async ({ page }) => {
  await openConcerts(page);
  for (const concert of buildConcerts()) {
    await expect(page.getByRole('button', { name: concert.data.title, exact: true })).toBeVisible();
  }
  // Fall concert is 2026-12-06T03:30Z, which is 7:30 PM on Saturday 5 Dec in Pacific time.
  await expect(page.getByRole('cell', { name: 'Sat, Dec 5, 2026, 7:30 PM PST' })).toBeVisible();
  await page.getByRole('button', { name: 'Placeholder Fall Concert', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Program order' }).locator('li')).toHaveText([
    /Overture to The Marriage of Figaro/,
    /Intermission/,
    /Symphony No\. 5/,
  ]);
});

test('reordering the program by keyboard buttons and by dragging persists after reload', async ({
  page,
}) => {
  await openConcerts(page);
  const title = `E2E Concert ${Date.now()}`;
  await page.getByRole('button', { name: 'Add concert' }).click();
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Semester').fill('Fall 2027');
  await page.getByLabel('Venue').fill('E2E Hall');
  await page.getByLabel('Concert date').fill('2027-03-13');
  await page.getByLabel('Concert time (Pacific)').fill('19:30');
  await page.getByRole('button', { name: 'Save concert' }).click();
  await expect(page.getByText(`Saved ${title}.`)).toBeVisible();
  await page.getByRole('button', { name: title, exact: true }).click();

  for (const piece of ['Capriccio Italien, Op. 45', 'Symphony No. 5 in C minor']) {
    await page.getByLabel('Piece to add').selectOption({ label: piece });
    await page.getByRole('button', { name: 'Add to program' }).click();
    await expect(page.getByText(`Added ${piece} to the program.`)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Add intermission' }).click();
  await expect(page.getByText('Added an intermission.')).toBeVisible();
  expect(await program(page)).toEqual([
    'Capriccio Italien, Op. 45',
    'Symphony No. 5 in C minor',
    'Intermission',
  ]);

  // Keyboard: focus the button and press Enter.
  const moveUp = page.getByRole('button', { name: 'Move Intermission up' });
  await moveUp.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Moved Intermission to position 2 of 3.')).toBeVisible();

  // Drag: the second piece onto the first row.
  const rows = page.getByRole('list', { name: 'Program order' }).locator('li');
  await rows.nth(2).dragTo(rows.nth(0));
  await expect(
    page.getByText(/Moved Symphony No\. 5 in C minor to position 1 of 3\./),
  ).toBeVisible();
  const expected = ['Symphony No. 5 in C minor', 'Capriccio Italien, Op. 45', 'Intermission'];
  expect(await program(page)).toEqual(expected);

  await page.reload();
  await page.getByRole('link', { name: 'Concerts' }).click();
  await page.getByRole('button', { name: title, exact: true }).click();
  await expect(rows).toHaveCount(3);
  expect(await program(page)).toEqual(expected);
  await expect(page.getByRole('cell', { name: 'Sat, Mar 13, 2027, 7:30 PM PST' })).toBeVisible();
});
