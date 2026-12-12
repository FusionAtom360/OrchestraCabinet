import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';
import { allowlist, createAccount, signIn } from './helpers';

const axeSource = readFileSync(
  createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
  'utf8',
);

const SCREENS = [
  ['Home', '#/'],
  ['People', '#/people'],
  ['Library', '#/library'],
  ['Concerts', '#/concerts'],
  ['Generators', '#/generators'],
  ['Sign-ups', '#/sign-ups'],
  ['History', '#/history'],
  ['Admin', '#/admin'],
] as const;

// Real browser, so colour contrast and layout are checked too (jsdom cannot).
async function seriousViolations(page: Page) {
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: typeof import('axe-core') }).axe;
    const results = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
  });
}

const sizes = [
  { name: '1280', width: 1280, height: 800 },
  { name: '375', width: 375, height: 800 },
];

test.describe('app shell', () => {
  test.beforeAll(async () => {
    await createAccount('shell-admin@example.com');
    await allowlist('shell-admin@example.com', 'admin');
  });

  for (const size of sizes) {
    test(`every screen has no serious accessibility violations at ${size.name} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await signIn(page, 'shell-admin@example.com');
      for (const [label, hash] of SCREENS) {
        await page.goto(`/${hash}`);
        await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible();
        expect(await seriousViolations(page), label).toEqual([]);
      }
    });

    test(`the shell does not scroll sideways at ${size.name} px`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await signIn(page, 'shell-admin@example.com');
      await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
      await page.getByRole('button', { name: 'Account menu' }).click();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });

    // Committed reference screenshots. Refreshed on purpose with UPDATE_SCREENSHOTS=1.
    test(`screenshot at ${size.name} px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await signIn(page, 'shell-admin@example.com');
      await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const path = process.env.UPDATE_SCREENSHOTS
        ? `tests/e2e/screenshots/home-${size.name}.png`
        : testInfo.outputPath(`home-${size.name}.png`);
      await page.screenshot({ path });
    });
  }

  test('the supplied logo is shown at or above the 108 px minimum and is not distorted', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await signIn(page, 'shell-admin@example.com');
    const logo = page.getByRole('banner').getByRole('img', { name: "The Master's University" });
    await expect(logo).toBeVisible();
    const box = await logo.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(108);
    const natural = await logo.evaluate(
      (img: HTMLImageElement) => img.naturalWidth / img.naturalHeight,
    );
    expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(natural, 1);
  });

  test('the sign-in screen has no serious violations', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test('an editor does not see Admin in the navigation', async ({ page }) => {
    await createAccount('shell-editor@example.com');
    await allowlist('shell-editor@example.com', 'editor');
    await signIn(page, 'shell-editor@example.com');
    await expect(page.getByRole('link', { name: 'History' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
  });
});
