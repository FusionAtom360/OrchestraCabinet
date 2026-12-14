import { expect, test } from '@playwright/test';
import { folderPrintList } from '../../src/core';
import {
  buildAssignments,
  buildChairs,
  buildConcerts,
  buildParts,
  buildPeople,
  buildPieces,
  DEV_ADMIN,
} from '../../fixtures/dummy';
import { allowlist, signIn } from './helpers';

// T-212. Run against the seeded emulators (test:e2e seeds first). The browser's clock is fixed
// at Tue 10 Nov 2026, noon Pacific, so the seeded fall concert (Sat 5 Dec) is the next concert.
const NOW = new Date('2026-11-10T20:00:00Z');
test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  await allowlist(DEV_ADMIN.email, 'admin');
});

// What the librarian's folder list says about the seeded fall concert, computed from the same
// fixtures the seed writes.
function expectedWarnings(): string[] {
  const concert = buildConcerts().find((c) => c.id === 'dummy-concert-1')!;
  const parts = buildParts();
  return folderPrintList({
    concert: concert.data,
    chairs: buildChairs()
      .filter((c) => c.concertId === concert.id)
      .map((c) => ({ id: c.id, ...c.data })),
    people: buildPeople().map((p) => ({ id: p.id, ...p.data })),
    assignments: buildAssignments()
      .filter((a) => a.concertId === concert.id)
      .map((a) => ({ id: a.id, ...a.data })),
    pieces: concert.data.programOrder.map((id) => ({
      id,
      title: buildPieces().find((p) => p.id === id)!.data.title,
      parts: parts.filter((p) => p.pieceId === id).map((p) => ({ id: p.id, ...p.data })),
    })),
  }).warnings.map((w) => w.message);
}

test('home shows the next 14 days, open deadlines, the next concert warnings and pinned links', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  await signIn(page, DEV_ADMIN.email);
  await expect(page.getByRole('heading', { name: 'Home', level: 1 })).toBeVisible();

  // Seeded events from 10 Nov to 24 Nov: the two below, and not the 2 Dec dress week.
  const events = page.getByRole('list', { name: 'Next 14 days' });
  await expect(events.getByText('Rehearsal: Full orchestra rehearsal')).toBeVisible();
  await expect(events.getByText('Sectional: Strings sectional')).toBeVisible();
  await expect(events.getByText('Dress rehearsal week')).toHaveCount(0);
  await expect(events.getByText('Tue, Nov 17')).toBeVisible();

  // Open deadlines: "Seating posted" (13 Nov) is open; "Parts out" (30 Oct) has passed.
  const deadlines = page.getByRole('list', { name: 'Open deadlines' });
  await expect(deadlines.getByText('Seating posted')).toBeVisible();
  await expect(deadlines.getByText('Parts out')).toHaveCount(0);

  await expect(
    page.getByText('Placeholder Fall Concert, Sat, Dec 5, 2026, 7:30 PM PST'),
  ).toBeVisible();
  const warnings = expectedWarnings();
  if (warnings.length === 0) {
    await expect(page.getByText('Nothing to check before copying.')).toBeVisible();
  } else {
    const list = page.getByRole('list', { name: 'Warnings before copying' });
    await expect(list.getByRole('listitem')).toHaveText(warnings.slice(0, 8));
    if (warnings.length > 8) {
      await expect(
        page.getByText(`and ${warnings.length - 8} more on the folder print list`),
      ).toBeVisible();
    }
  }

  const folder = page.getByRole('link', { name: /OneDrive Librarian folder/ });
  await expect(folder).toHaveAttribute('href', /^https:\/\//);
  await expect(page.getByRole('link', { name: 'Templates' })).toHaveAttribute(
    'href',
    '#/generators',
  );

  // The Done-when cap: Home reads eight collections once each (events, concerts, settings, chairs,
  // assignments, people, pieces, parts). D-014 raises the cap from 5 to 8.
  await expect(page.locator('[data-home-reads]')).toHaveAttribute('data-home-reads', '8');
});

test('an admin changes the pinned Librarian link and Home shows it', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await signIn(page, DEV_ADMIN.email);
  await page.getByRole('link', { name: 'Admin' }).click();
  const url = page.getByLabel('Web address for link 1');
  await expect(url).toBeVisible();
  await url.fill('https://onedrive.example.org/librarian-e2e');
  await page.getByRole('button', { name: 'Save pinned links' }).click();
  await expect(page.getByText('Saved the pinned links.')).toBeVisible();

  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByRole('link', { name: /OneDrive Librarian folder/ })).toHaveAttribute(
    'href',
    'https://onedrive.example.org/librarian-e2e',
  );
  await expect(page.locator('[data-home-reads]')).toHaveAttribute('data-home-reads', '8');
});
