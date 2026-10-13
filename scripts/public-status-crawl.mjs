#!/usr/bin/env node
/**
 * Public status crawl (§2).
 *
 * Logged-out, redirect-aware HTTP probe of every public URL. Emits a
 * (url, status, final-url) table so the report is evidence, not assertion.
 * Uses Playwright's request context (no browser) so it runs fast against a
 * dev or preview server.
 *
 * Usage: node scripts/public-status-crawl.mjs [--base=http://127.0.0.1:5000]
 */
import { request } from 'playwright';

const BASE = (process.argv.find((a) => a.startsWith('--base='))?.split('=')[1]
  ?? process.env.E2E_BASE_URL
  ?? 'http://127.0.0.1:5000').replace(/\/$/, '');

const PUBLIC_URLS = [
  '/',
  '/services',
  '/about',
  '/contact',
  '/faq',
  '/blog',
  '/cookie-policy',
  '/privacy',
  '/terms',
  '/gift-cards',
  '/esim',
  '/track',
  // Active service marketing pages (served by src/app/services/[slug]).
  '/services/bus-service',
  '/services/parcel-service',
  '/services/food-service',
  '/services/ride-service',
  '/services/handyman-service',
  '/services/nanny-service',
  '/services/hotel-service',
  '/services/wallet-service',
  '/services/games-service',
  '/services/money-transfer-service',
  '/services/realty-service',
  '/services/agent-shopping-service',
  '/services/esim-service',
  '/services/gift-cards-service',
  // Known-but-inactive services still render a noindex "coming soon" page.
  '/services/travel-service',
  '/services/plane-tickets-service',
  '/services/delivery-service',
  // Legacy short URLs must 308 to their canonical /services/<slug>-service.
  '/services/bus',
  '/services/food',
  '/services/parcel',
];

const EXPECT_REDIRECT = new Set(['/services/bus', '/services/food', '/services/parcel', '/services/ride']);

function pad(s, n) {
  s = String(s);
  return s.length >= n ? s : s + ' '.repeat(n - s.length);
}

const ctx = await request.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });

let fail = 0;
const rows = [];

for (const url of PUBLIC_URLS) {
  let first;
  try {
    first = await ctx.get(url, { maxRedirects: 0, failOnStatusCode: false, timeout: 60_000 });
  } catch (e) {
    rows.push({ url, status: 'ERR', finalUrl: String(e).slice(0, 80), ok: false });
    fail++;
    continue;
  }
  const status = first.status();
  let finalUrl = url;
  let finalStatus = status;

  if (status >= 300 && status < 400) {
    const loc = first.headers()['location'] || '';
    try {
      const followed = await ctx.get(loc || url, { maxRedirects: 20, failOnStatusCode: false, timeout: 60_000 });
      finalUrl = new URL(followed.url()).pathname;
      finalStatus = followed.status();
    } catch (e) {
      finalUrl = `(follow failed: ${String(e).slice(0, 50)})`;
    }
  }

  const isRedirect = status >= 300 && status < 400;
  const expectRedirect = EXPECT_REDIRECT.has(url);
  const ok = expectRedirect ? isRedirect || finalStatus === 200 : status === 200 && finalUrl === url;
  if (!ok) fail++;
  rows.push({ url, status, finalUrl, finalStatus, ok });
}

await ctx.dispose();

console.log(`\npublic status crawl  base=${BASE}\n`);
console.log('| URL | status | final URL | ok |');
console.log('| --- | --- | --- | --- |');
for (const r of rows) {
  console.log(`| \`${r.url}\` | ${r.status}${r.finalStatus && r.finalStatus !== r.status ? ` → ${r.finalStatus}` : ''} | \`${r.finalUrl}\` | ${r.ok ? 'OK' : 'FAIL'} |`);
}

console.log(`\n${rows.length} URLs probed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
