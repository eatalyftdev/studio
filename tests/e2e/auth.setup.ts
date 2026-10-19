import { test as setup, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Optional authenticated setup for the manifests e2e suite (ITEM 5).
 *
 * Runs only when a dedicated test account is provided via
 * `E2E_AGENCY_EMAIL` / `E2E_AGENCY_PASSWORD` (CI secrets). It stores the
 * session in `test-results/.auth/agency.json`, which the `authenticated`
 * Playwright project reuses. Never point this at production accounts.
 */
export const AUTH_STATE = path.join('test-results', '.auth', 'agency.json');

setup('sign in a seeded agency test account', async ({ page }) => {
  const email = process.env.E2E_AGENCY_EMAIL;
  const password = process.env.E2E_AGENCY_PASSWORD;
  if (!email || !password) throw new Error('E2E_AGENCY_EMAIL / E2E_AGENCY_PASSWORD must be set');

  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"], input[name="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page
    .locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Log in")')
    .first()
    .click();

  await expect(page.locator('input[type="password"]')).toHaveCount(0, { timeout: 60_000 });

  fs.mkdirSync(path.dirname(AUTH_STATE), { recursive: true });
  await page.context().storageState({ path: AUTH_STATE });
});
