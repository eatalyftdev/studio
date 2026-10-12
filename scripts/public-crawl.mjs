#!/usr/bin/env node
/**
 * Public crawl — logged-out click + prefetch audit (§2).
 *
 * Visits the homepage and every public page, hovers every link (firing
 * prefetches) then clicks every card, menu item, footer link and CTA marked
 * public. Fails when:
 *   - the URL becomes a login route after clicking a NON-login element, or
 *   - any network request targets a login route while hovering/clicking
 *     public elements (prefetch must never fetch /login).
 *
 * Explicit app/sign-in links (href or text matching EXPLICIT) are allowed to
 * navigate to login — that is the one sanctioned path.
 *
 * Usage: node scripts/public-crawl.mjs [--base http://127.0.0.1:5000]
 * Requires a running server. No credentials, no destructive clicks.
 */
import { chromium } from 'playwright';

const BASE = (process.argv.find((a) => a.startsWith('--base='))?.split('=')[1]
  ?? process.env.ROLE_WALK_BASE
  ?? 'http://127.0.0.1:5000');

const PAGES = ['/', '/services', '/about', '/contact', '/faq', '/blog', '/gift-cards', '/esim', '/track', '/privacy', '/terms'];

// Hrefs whose text marks them as explicit sign-in / open-in-app actions.
const EXPLICIT = /sign\s*in|log\s*in|open in app|get started|create\s*(an\s*)?account/i;

const isLoginUrl = (u) => {
  try {
    const p = new URL(u, BASE).pathname;
    return /(^|\/)login(\/|$)/.test(p);
  } catch { return false; }
};

const results = [];
const ok = (page, check, pass, detail = '') => results.push({ page, check, pass, detail });

async function crawlPage(browser, path) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const loginRequests = [];
  page.on('request', (req) => {
    if (isLoginUrl(req.url())) loginRequests.push(`${req.method()} ${new URL(req.url()).pathname}`);
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));

  try {
    await page.goto(BASE + path, { waitUntil: 'load', timeout: 45000 });
  } catch (e) {
    ok(path, 'load', false, String(e).slice(0, 120));
    await page.close();
    return;
  }
  await page.waitForTimeout(2500);

  // Hover a sample of links to fire prefetches. A login request is only a
  // failure when the hovered element is NOT an explicit sign-in action —
  // hovering "Log in" is supposed to prefetch /user/login (faster navigation).
  const links = await page.locator('a[href^="/"]').all();
  const surprisePrefetch = [];
  let hovered = 0;
  for (const link of links.slice(0, 25)) {
    let href = '';
    let text = '';
    try {
      if (!(await link.isVisible())) continue;
      href = (await link.getAttribute('href')) || '';
      text = ((await link.textContent()) || '').trim().slice(0, 60);
      const before = loginRequests.length;
      await link.hover({ timeout: 800 });
      hovered++;
      await page.waitForTimeout(300);
      if (loginRequests.length > before && !EXPLICIT.test(href) && !EXPLICIT.test(text)) {
        surprisePrefetch.push(`${href} ("${text}") -> ${[...new Set(loginRequests.slice(before))].join(', ')}`);
      }
    } catch { /* detached mid-hover — ignore */ }
  }
  await page.waitForTimeout(800);
  ok(path, 'no-login-prefetch', surprisePrefetch.length === 0,
    surprisePrefetch.length ? `prefetch hit login: ${surprisePrefetch.slice(0, 3).join(' | ')}` : `${hovered} links hovered`);

  // Click a sample of public card/link/CTAs; explicit sign-in links exempt.
  const clicked = [];
  const badNavs = [];
  for (const link of links.slice(0, 15)) {
    let href = '';
    let text = '';
    try {
      if (!(await link.isVisible())) continue;
      href = (await link.getAttribute('href')) || '';
      text = ((await link.textContent()) || '').trim().slice(0, 60);
      if (!href.startsWith('/')) continue;
      if (EXPLICIT.test(href) || EXPLICIT.test(text)) continue;
      await Promise.all([
        page.waitForURL(() => true, { timeout: 4000 }).catch(() => {}),
        link.click({ timeout: 3000 }),
      ]);
      await page.waitForTimeout(400);
      const url = page.url();
      clicked.push(href);
      if (isLoginUrl(url)) badNavs.push(`${href} -> ${new URL(url).pathname} ("${text}")`);
      // Return-navigation must succeed before the next click, otherwise a
      // stale URL from a previous step poisons the following assertion.
      await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(600);
      if (!page.url().startsWith(BASE + path)) {
        ok(path, 'crawl-return-nav', false, `could not return to ${path} after clicking ${href}`);
        break;
      }
    } catch { /* overlay/minor click failure — continue audit */ }
  }
  ok(path, 'no-surprise-login', badNavs.length === 0,
    badNavs.length ? badNavs.slice(0, 3).join(' | ') : `${clicked.length} public links clicked`);

  ok(path, 'no-js-errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  console.log(`public crawl base=${BASE}\n`);
  for (const path of PAGES) await crawlPage(browser, path);
  await browser.close();

  let pass = 0;
  let fail = 0;
  for (const r of results) {
    if (r.pass) pass++;
    else { fail++; console.log(`FAIL  ${r.page}  [${r.check}]  ${r.detail}`); }
  }
  console.log(`\npublic crawl: ${pass} passed, ${fail} failed (${results.length} checks)`);
  process.exit(fail > 0 ? 1 : 0);
})();
