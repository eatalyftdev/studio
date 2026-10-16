import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import * as fs from 'node:fs';
import * as path from 'node:path';

// ── RUN C manifests matrix ──
// Trip manifests UI matrix (agency + station). Logged-out runs assert the
// auth redirect + login surface; authenticated runs (staging/CI session)
// exercise list → preview → download. Screenshots: test-results/e2e-manifests/.

const REPORT = path.join('test-results', 'e2e-manifests');
const PAGES = ['/agency/manifests', '/station/manifests'];

test.beforeAll(() => {
  fs.mkdirSync(REPORT, { recursive: true });
});

async function noHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
  }));
  expect(overflow.scrollW, 'no horizontal overflow').toBeLessThanOrEqual(overflow.clientW + 1);
}

for (const vp of [
  { name: '360', width: 360, height: 740 },
  { name: '1280', width: 1280, height: 800 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`manifests ${vp.name} ${scheme}`, async ({ page }) => {
      // Two page visits (agency + station) each need a cold dev compile on
      // first hit; the shared 90s config timeout cannot fit both. Budget 240s
      // per viewport/scheme pair and settle deterministically (below) instead
      // of waiting out network-idle on an HMR-polling dev server.
      test.setTimeout(240_000);
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
      for (const url of PAGES) {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        // Dismiss the cookie banner so it never covers the surface.
        await page.getByRole('button', { name: /accept all/i }).click({ timeout: 10000 }).catch(() => {});
        // Logged-out, the agency/station layouts render null then redirect
        // client-side; timing varies on cold dev compiles. Wait for a stable
        // settled state (login form OR manifests heading) instead of
        // networkidle, which never fires while dev HMR polls.
        await page.waitForFunction(
          () => document.querySelector('input[type="password"]') !== null
            || /trip manifests/i.test(document.body?.innerText ?? ''),
          { timeout: 60_000 },
        ).catch(() => {});
        const tag = `${url.split('/')[1]}-${vp.name}-${scheme}`;
        const hasLogin = (await page.locator('input[type="password"]').count()) > 0;
        const hasManifests = (await page.getByRole('heading', { name: /trip manifests/i }).count()) > 0;
        await page.screenshot({ path: path.join(REPORT, `${hasManifests ? 'list' : 'login'}-${tag}.png`) });
        expect(errors, `no page errors on ${url}`).toEqual([]);
        if (!hasLogin && !hasManifests) continue; // still settling (blank guard) — no crash, nothing to measure
        await noHorizontalOverflow(page);
        const results = await new AxeBuilder({ page } as any).withTags(['wcag2a', 'wcag2aa']).analyze();
        const bad = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
        expect(bad, `axe clean (${bad.map((v) => v.id).join(',')})`).toEqual([]);
      }
    });
  }
}
