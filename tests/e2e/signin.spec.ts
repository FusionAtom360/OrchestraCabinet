import { expect, test } from '@playwright/test';
import { allowlist, markUnverified, signIn } from './helpers';

test('an allowlisted editor signs in and lands on the home screen', async ({ page }) => {
  await allowlist('editor@example.com', 'editor');
  await signIn(page, 'editor@example.com');
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  await page.getByRole('button', { name: 'Account menu' }).click();
  await expect(page.getByText('editor@example.com')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
});

test('a signed-in user who is not on the allowlist is told to ask an admin', async ({ page }) => {
  await signIn(page, 'stranger@example.com');
  await expect(page.getByRole('alert')).toContainText('not on the access list');
  await expect(page.getByRole('heading', { name: 'Home' })).toHaveCount(0);
});

test('the sign-in screen offers Google only', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveCount(0);
  await expect(page.getByLabel('Password')).toHaveCount(0);
});

test('an allowlisted account whose email is not verified sees why, not the home screen', async ({
  page,
}) => {
  await allowlist('unverified@example.com', 'editor');
  await signIn(page, 'unverified@example.com');
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  await markUnverified('unverified@example.com');

  await page.reload();
  await expect(page.getByRole('alert')).toContainText('not verified');
  await expect(page.getByRole('alert')).toContainText('unverified@example.com');
  await expect(page.getByRole('heading', { name: 'Home' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'People' })).toHaveCount(0);
});
