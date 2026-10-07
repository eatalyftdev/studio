/**
 * Admin nav crawl (Part 3 §1).
 *
 * Logs in with the seeded admin from env (never hard-coded) and clicks EVERY
 * sidebar item in each panel (admin first). For each: final URL, status of
 * the _rsc request, console/chunk-load errors, whether real content rendered,
 * load time.
 *
 * Usage:
 *   E2E_BASE_URL=https://<preview>.vercel.app \
 *   E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... \
 *   npx playwright test tests/e2e/admin-crawl.spec.ts
 *
 * Failures are reported with causes — the table goes in the PR report.
 */
import { expect, test, type Page } from '@playwright/test';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? '';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? '';

interface CrawlRow {
  href: string;
  finalUrl: string;
  rscStatus: number | null;
  consoleErrors: string[];
  chunkErrors: string[];
  rendered: boolean;
  loadMs: number;
}

async function login(page: Page): Promise<void> {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'E2E_ADMIN_EMAIL/PASSWORD not set');
  await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
  await page.getByLabel(/email/i).fill(ADMIN_EMAIL);
  await page.getByLabel(/password/i).fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: /sign in|log in/i }).click();
  await page.waitForURL(/\/admin\/(dashboard)?/, { timeout: 30_000 });
}

test.describe('admin nav crawl', () => {
  test('every admin sidebar item opens with real content', async ({ page }) => {
    await login(page);

    const hrefs = await page.evaluate(() =>
      [...document.querySelectorAll('aside a[href^="/admin"]')]
        .map((a) => a.getAttribute('href')!)
        .filter((h, i, arr) => arr.indexOf(h) === i),
    );
    expect(hrefs.length, 'no admin sidebar links found — login may have failed').toBeGreaterThan(10);

    const rows: CrawlRow[] = [];
    for (const href of hrefs.slice(0, 60)) {
      const consoleErrors: string[] = [];
      const chunkErrors: string[] = [];
      const onConsole = (m: { type: () => string; text: () => string }) => {
        if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300));
      };
      const onPageError = (e: Error) => {
        if (/chunk/i.test(e.message)) chunkErrors.push(e.message.slice(0, 300));
        else consoleErrors.push(e.message.slice(0, 300));
      };
      page.on('console', onConsole);
      page.on('pageerror', onPageError);

      let rscStatus: number | null = null;
      page.on('response', (r) => {
        if (r.url().includes('_rsc')) rscStatus = r.status();
      });

      const t0 = Date.now();
      await page.goto(href, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1200);
      const loadMs = Date.now() - t0;

      const rendered = await page.evaluate(() => {
        const main = document.querySelector('main');
        const text = (main?.innerText ?? document.body.innerText ?? '').trim();
        return text.length > 200;
      });

      rows.push({ href, finalUrl: page.url(), rscStatus, consoleErrors, chunkErrors, rendered, loadMs });
      page.removeListener('console', onConsole);
      page.removeListener('pageerror', onPageError);
    }

    const failures = rows.filter((r) => !r.rendered || r.consoleErrors.length > 0 || r.chunkErrors.length > 0);
    if (failures.length > 0) {
      console.log('[admin-crawl] FAILURES\n' + failures.map((r) =>
        `  ${r.href} → ${r.finalUrl} rsc=${r.rscStatus} load=${r.loadMs}ms rendered=${r.rendered} console=${r.consoleErrors.slice(0, 2).join(' | ')} chunk=${r.chunkErrors.join(' | ')}`,
      ).join('\n'));
    }
    const notRendered = rows.filter((r) => !r.rendered);
    expect(notRendered, `pages with no real content: ${notRendered.map((r) => r.href).join(', ')}`).toHaveLength(0);
  });
});
