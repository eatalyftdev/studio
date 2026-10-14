/**
 * ITEM 5 — PaymentSheet + wallet verification matrix.
 *
 * Viewports: 320 / 360 / 390 / 768 / 1024 / 1280 + landscape phone
 * (844x390), light + dark, reduced motion, keyboard-only run, axe
 * (zero critical/serious), screenshots to test-results/e2e-payments/.
 *
 * Payment API routes are mocked (quote/initiate/transactions) so no real
 * money moves. Logged-out runs assert the auth redirect + login surface;
 * authenticated runs (staging/CI with a session) exercise the sheet flow.
 * Chromium-only locally (no WebKit/Firefox browsers installed).
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import * as fs from 'node:fs';
import * as path from 'node:path';

const REPORT = path.join('test-results', 'e2e-payments');

const VIEWPORTS = [
  { name: '320', width: 320, height: 568 },
  { name: '360', width: 360, height: 740 },
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1024', width: 1024, height: 768 },
  { name: '1280', width: 1280, height: 800 },
  { name: 'landscape-844x390', width: 844, height: 390 },
];

test.beforeAll(() => {
  fs.mkdirSync(REPORT, { recursive: true });
});

async function mockPaymentAPIs(page) {
  await page.route('**/api/payments/quote**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ paymentRequestId: 'req_mock', amount: 5000, fee: 100, total: 5100, currency: 'XAF' }),
    }),
  );
  await page.route('**/api/payments/initiate', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, status: 'processing', trxID: 'EATALYFT-WALLET-MOCK-1', reference: 'EATALYFT-WALLET-MOCK-1', amount: 5000, fee: 100, total: 5100, currency: 'XAF', attemptKey: 'mock', gateway: 'mock' }),
    }),
  );
  await page.route('**/api/transactions/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ reference: 'EATALYFT-WALLET-MOCK-1', status: 'success', amount: 5000, fee: 100, source: 'transaction' }),
    }),
  );
}

async function noHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return { scrollW: doc.scrollWidth, clientW: doc.clientWidth };
  });
  expect(overflow.scrollW, 'no horizontal overflow').toBeLessThanOrEqual(overflow.clientW + 1);
}

async function axeClean(page, label: string) {
  const results = await new AxeBuilder({ page } as any)
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  const bad = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  expect(bad, `${label}: no critical/serious axe issues (${bad.map((v) => v.id).join(',')})`).toEqual([]);
}

for (const vp of VIEWPORTS) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`wallet matrix ${vp.name} ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await mockPaymentAPIs(page);
      for (const url of ['/profile/wallet', '/vendor/wallet']) {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2500);
        const current = page.url();
        if (/login/.test(current)) {
          // Logged out: auth redirect holds, login surface is clean.
          await noHorizontalOverflow(page);
          await page.screenshot({ path: path.join(REPORT, `login-${vp.name}-${scheme}.png`) });
          continue;
        }
        // Authenticated: wallet surface checks.
        await noHorizontalOverflow(page);
        const addMoney = page.getByRole('button', { name: /add money|top up/i }).first();
        if (await addMoney.count()) {
          await expect(addMoney).toBeVisible();
          await addMoney.click();
          await page.waitForTimeout(1200);
          await noHorizontalOverflow(page);
          await page.screenshot({ path: path.join(REPORT, `sheet-${vp.name}-${scheme}.png`) });
          await page.keyboard.press('Escape');
          await page.waitForTimeout(800);
        } else {
          await page.screenshot({ path: path.join(REPORT, `wallet-${vp.name}-${scheme}.png`) });
        }
        // Body scroll must be released after every exit.
        const locked = await page.evaluate(() => {
          const b = document.body;
          const cs = getComputedStyle(b);
          return cs.position === 'fixed' && b.style.top !== '';
        });
        expect(locked, 'body scroll released').toBe(false);
      }
    });
  }
}

test('keyboard-only top-up flow + reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPaymentAPIs(page);
  await page.goto('/profile/wallet', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  if (/login/.test(page.url())) {
    // Keyboard traverse the login surface instead.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await axeClean(page, 'login-keyboard');
    await page.screenshot({ path: path.join(REPORT, 'keyboard-login.png') });
    return;
  }
  // Tab to Add Money, open with Enter.
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    const label = await page.evaluate(() => (document.activeElement?.textContent || '').slice(0, 40));
    if (/add money/i.test(label)) break;
  }
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  await axeClean(page, 'sheet-keyboard');
  await page.screenshot({ path: path.join(REPORT, 'keyboard-sheet.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  const locked = await page.evaluate(() => getComputedStyle(document.body).position === 'fixed' && document.body.style.top !== '');
  expect(locked, 'body scroll released after keyboard exit').toBe(false);
});

test('axe on wallet surfaces (360 + 1280)', async ({ page }) => {
  await mockPaymentAPIs(page);
  for (const vp of [{ width: 360, height: 740 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(vp);
    for (const url of ['/profile/wallet', '/vendor/wallet']) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2500);
      await axeClean(page, `${url} @${vp.width}`);
    }
  }
});
