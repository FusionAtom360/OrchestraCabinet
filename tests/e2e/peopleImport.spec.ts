import { expect, test } from '@playwright/test';
import { buildXlsx } from '../../src/core/xlsx.testkit';
import { allowlist, signIn } from './helpers';

// T-202. A generated .xlsx stands in for the G-3 Orchestra_List.xlsx until the owner supplies it.
const EDITOR = 'import-editor@example.com';
const SHEET = [
  ['First name', 'Last name', 'E-mail', 'Status', 'Instrument'],
  ['Imogen', 'Importer', 'imogen.importer@example.com', 'Student', 'Bassoon'],
  ['Ivor', 'Importer', 'ivor.importer@example.com', 'Faculty', 'Tuba'],
  ['Ingrid', 'Badstatus', '', 'Wizard', 'Flute'],
];

test.beforeAll(async () => {
  await allowlist(EDITOR, 'editor');
});

test('importing a spreadsheet twice creates no duplicates and skips the bad-status row', async ({
  page,
}) => {
  await signIn(page, EDITOR);
  await page.getByRole('link', { name: 'People' }).click();
  await page.getByText('Import from a spreadsheet').click();

  const upload = async () => {
    await page.getByLabel('Spreadsheet file').setInputFiles({
      name: 'Orchestra_List.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from(buildXlsx(SHEET)),
    });
  };

  await upload();
  await expect(
    page.getByText('2 to add, 0 to change, 0 unchanged or repeated, 1 with errors'),
  ).toBeVisible();
  await expect(page.getByText('Unknown status "Wizard"')).toBeVisible();
  await page.getByRole('button', { name: 'Save 2 people' }).click();
  await expect(page.getByText('Imported 2 people.')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Display name for Imogen Importer')).toHaveCount(1);
  await expect(page.getByLabel('Display name for Ingrid Badstatus')).toHaveCount(0);

  await page.getByText('Import from a spreadsheet').click();
  await upload();
  await expect(
    page.getByText('0 to add, 0 to change, 2 unchanged or repeated, 1 with errors'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save 0 people' })).toBeDisabled();
});
