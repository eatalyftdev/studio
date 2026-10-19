import { test, expect } from '@playwright/test';

// Authenticated manifests smoke (ITEM 5). Runs in the `authenticated`
// Playwright project, which reuses the session saved by `auth.setup.ts` for the
// seeded agency test account. When no credentials are configured the project
// (and therefore this file) is not selected.

const PAGES = ['/agency/manifests', '/station/manifests'];

for (const url of PAGES) {
  test(`signed-in ${url} renders without crashing`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toBeVisible();

    // The seeded account must actually be signed in (no password field).
    await expect(page.locator('input[type="password"]')).toHaveCount(0);

    const overflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollW).toBeLessThanOrEqual(overflow.clientW + 1);
    expect(errors).toEqual([]);
  });
}
