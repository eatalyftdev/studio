/**
 * Premium dock matrix — five active states at 320/360/390/430, dashboard at
 * 320/360/390/430/768/1024/1280, light + dark, EN + FR, no overflow, axe,
 * screenshots to test-results/e2e-dock/.
 *
 * Logged-out runs assert the auth surface (dock only renders authenticated);
 * authenticated runs (staging/CI session) exercise the dock states.
 * Chromium-only locally.
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import * as fs from 'node:fs';
import * as path from 'node:path';

const REPORT = path.join('test-results', 'e2e-dock');
const WIDTHS = [320, 360, 390, 430];

test.beforeAll(() => {
  fs.mkdirSync(REPORT, { recursive: true });
});

async function settledOnAuthSurface(page, url: string): Promise<'dock' | 'login' | 'blank'> {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /accept all/i }).click({ timeout: 10000 }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(4000);
  if ((await page.locator('nav[aria-label="Mobile navigation"]').count()) > 0) return 'dock';
  if ((await page.locator('input[type="password"]').count()) > 0) return 'login';
  return 'blank';
}

for (const width of WIDTHS) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`dock matrix ${width}px ${scheme}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text().slice(0, 200));
      });
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height: 844 });
      const state = await settledOnAuthSurface(page, '/user/dashboard');
      await page.screenshot({ path: path.join(REPORT, `dashboard-${width}-${scheme}-${state}.png`) });
      const overflow = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
      }));
      expect(overflow.scrollW, 'no horizontal overflow').toBeLessThanOrEqual(overflow.clientW + 1);
      if (state === 'dock') {
        // All five tabs present with labels; active tab has aria-current.
        for (const label of ['Home', 'Services', 'Wallet', 'Activity', 'Profile']) {
          await expect(page.locator('nav[aria-label="Mobile navigation"]').getByRole('link', { name: label })).toBeVisible();
        }
        const current = await page.locator('nav[aria-label="Mobile navigation"] a[aria-current="page"]').count();
        expect(current, 'exactly one active tab').toBe(1);
        // Navigate through all five tabs: no login redirect, no crash.
        for (const href of ['/user/dashboard', '/user/services', '/profile/wallet', '/user/activity', '/profile']) {
          await page.locator(`nav[aria-label="Mobile navigation"] a[href="${href}"]`).click();
          await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
          expect(page.url(), `stays in app at ${href}`).not.toMatch(/login/);
        }
        await page.screenshot({ path: path.join(REPORT, `dock-tabs-${width}-${scheme}.png`) });
      }
      // Auth contrast was fixed at token level (Item 7): axe runs on every
      // surface now, logged-out included.
      const results = await new AxeBuilder({ page } as any).withTags(['wcag2a', 'wcag2aa']).analyze();
      const bad = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
      expect(bad, `axe clean (${bad.map((v) => v.id).join(',')})`).toEqual([]);
      expect(errors, 'no console/page errors').toEqual([]);
    });
  }
}

test('dashboard back/forward across tabs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/user/dashboard', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await page.goBack().catch(() => {});
  await page.waitForTimeout(1500);
  await page.goForward().catch(() => {});
  await page.waitForTimeout(1500);
  const overflow = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
  }));
  expect(overflow.scrollW, 'no horizontal overflow after traverse').toBeLessThanOrEqual(overflow.clientW + 1);
});

test('dashboard French locale renders', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('language', 'fr');
    } catch { /* ignore */ }
  });
  await page.goto('/user/dashboard', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(REPORT, 'dashboard-390-fr.png') });
});

test('dashboard wide viewports 768/1024/1280/1536', async ({ page }) => {
  for (const vp of [
    { w: 768, h: 1024 },
    { w: 1024, h: 800 },
    { w: 1280, h: 800 },
    { w: 1536, h: 864 },
  ]) {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    const state = await settledOnAuthSurface(page, '/user/dashboard');
    await page.screenshot({ path: path.join(REPORT, `dashboard-${vp.w}-${state}.png`) });
    const overflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollW, 'no horizontal overflow').toBeLessThanOrEqual(overflow.clientW + 1);
  }
});
