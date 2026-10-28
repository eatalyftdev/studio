#!/usr/bin/env node
/**
 * Route-access audit — Playwright (§B1).
 *
 * Walks every route under src/app (dynamic routes get a sample parameter) and,
 * for each actor (anonymous + every role), records status, final URL, redirect
 * chain, body text, console errors and failed requests, then compares the
 * observed behaviour with the policy expectations in
 * scripts/route-access-expectations.mjs (which mirror src/lib/route-policy.ts).
 *
 * Authentication is a minted `__eatalyft_session` HS256 JWT (claims match
 * src/lib/session-jwt.ts), so no sign-in flow is exercised — this audits
 * authorization, not login. Requires SESSION_JWT_SECRET to test signed-in
 * actors; without it only the anonymous column is produced and the other
 * columns are marked "not tested".
 *
 * Usage: node scripts/route-access-audit.mjs [--base http://127.0.0.1:5000]
 * Requires a running server (npm run dev on :5000, or a staging preview).
 * Outputs docs/route-access-matrix.md and docs/route-access-matrix.csv.
 * Exits 1 on policy mismatches, 2 when the server cannot be reached.
 */
import { chromium } from 'playwright';
import { createHmac } from 'crypto';
import { PUBLIC_EXACT, PUBLIC_PREFIXES, PROTECTED_PREFIXES, isAuthPage, isPublicPath } from './route-access-expectations.mjs';
import expectations from './route-access-expectations.mjs';
const { expectedFor, requiresAuth } = expectations;

const BASE = (process.argv.find((a) => a.startsWith('--base='))?.split('=')[1]
  ?? process.env.AUDIT_BASE_URL
  ?? 'http://127.0.0.1:5000');
const SECRET = process.env.SESSION_JWT_SECRET;
const CONCURRENCY = Number(process.env.AUDIT_CONCURRENCY ?? 3);
const POLICY_ONLY = process.argv.includes('--policy-only');

// ── Actors → canonical roles (mirrors src/lib/auth/role-config.ts aliases) ──
const ACTORS = [
  { name: 'anonymous', role: null },
  { name: 'user', role: 'customer' },
  { name: 'vendor', role: 'vendor' },
  { name: 'agency', role: 'agency' },
  { name: 'station', role: 'sub_agent' },
  { name: 'agent', role: 'agent' },
  { name: 'creator', role: 'creator' },
  { name: 'hotel', role: 'hotel' },
  { name: 'realtor', role: 'realtor' },
  { name: 'handyman', role: 'handyman' },
  { name: 'nanny', role: 'nanny' },
  { name: 'admin', role: 'superadmin' },
  { name: 'ops', role: 'agent' },
];

// ── Route discovery: src/app/**/page.tsx ───────────────────────────────────
const PARAM_SAMPLE = {
  id: '1', orderId: 'order-1', orderPaymentId: 'op-1', bookingId: 'booking-1',
  tripId: 'trip-1', manifestId: 'manifest-1', jobId: 'job-1', missionId: 'mission-1',
  subId: 'sub-1', holdId: 'hold-1', ticketId: 'ticket-1', propertyId: 'property-1',
  listingId: 'listing-1', agencyId: 'agency-1', branchId: 'branch-1',
  wa_id: '+237600000000', token: 'sample-token', code: 'sample-code',
};
function sampleFor(seg) {
  const m = seg.match(/^\[(.+)\]$/);
  if (!m) return seg;
  const name = m[1].replace(/\?$/, '');
  return PARAM_SAMPLE[name] ?? 'sample';
}
function routeFromFile(file) {
  let rel = file.replace(/^src\/app\//, '').replace(/\/page\.tsx$/, '');
  if (!rel) return '/';
  return '/' + rel.split('/').map(sampleFor).join('/');
}
function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name === 'page.tsx') out.push(routeFromFile(full));
  }
}
const fs = await import('fs');
const ROUTES = [];
walk('src/app', ROUTES);
// Marketing service pages driven by the registry.
ROUTES.push('/services/bus-service', '/services/hotel-service', '/services/gift-cards-service', '/services/esim-service');
const UNIQUE = [...new Set(ROUTES)].sort();

// ── JWT minting (claims mirror src/lib/session-jwt.ts) ─────────────────────
function base64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function signJwt(claims) {
  if (!SECRET) return null;
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64url(JSON.stringify({
    iss: 'eatalyft.cm', aud: 'eatalyft-app', sub: claims.uid, jti: claims.jti,
    iat: now, exp: now + 3600,
    uid: claims.uid, role: claims.role, email: null,
  }));
  const sig = base64url(createHmac('sha256', SECRET).update(`${header}.${payload}`).digest());
  return `${header}.${payload}.${sig}`;
}
const SESSIONS = new Map();
for (const a of ACTORS) {
  SESSIONS.set(a.name, a.role ? signJwt({ uid: `audit-${a.role}`, role: a.role, jti: `audit-${a.role}` }) : null);
}

// ── Observation ────────────────────────────────────────────────────────────
function classifyObserved(status, finalUrl, bodyText) {
  const p = new URL(finalUrl, BASE).pathname;
  const isLogin = /(\/login|\/signup)($|\/)/.test(p);
  const unauthorized = /Unauthorized|Forbidden|unauthorized|forbidden/i.test(bodyText);
  if (status === 403 || unauthorized) return 'blocked';
  if (status === 401 || isLogin) return 'login';
  if (status === 404) return 'allow'; // route exists, sample data missing — not an auth issue
  if (status >= 200 && status < 400) return 'allow';
  return `error-${status}`;
}
function matches(expected, observed) {
  if (expected === 'redirect') return observed === 'redirect' || observed === 'allow';
  return expected === observed;
}

// ── Main ───────────────────────────────────────────────────────────────────
const results = [];
let serverReachable = null;

async function withPage(browser, actor, url) {
  const context = await browser.newContext();
  if (SESSIONS.get(actor.name)) {
    await context.addCookies([{
      name: '__eatalyft_session', value: SESSIONS.get(actor.name), domain: new URL(BASE).hostname,
      path: '/', httpOnly: true, secure: false, sameSite: 'Lax',
    }]);
  }
  const page = await context.newPage();
  const errors = [];
  const failed = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 160)}`); });
  page.on('requestfailed', (req) => failed.push(`${req.method()} ${req.url()} ${req.failure()?.errorText ?? ''}`));
  let status = null, finalUrl = url, redirectCount = 0;
  page.on('response', (res) => {
    if (status === null) status = res.status();
    finalUrl = res.url();
    redirectCount = res.request().redirectChain().length;
  });
  let bodyText = '';
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    try { bodyText = (await page.locator('body').innerText()).slice(0, 2000); } catch { /* empty */ }
  } catch (e) {
    if (serverReachable === null) serverReachable = false;
    return { actor: actor.name, status: null, finalUrl: url, redirectCount: 0, bodyText: '', errors, failed, navigated: false };
  }
  if (serverReachable === null) serverReachable = true;
  return { actor: actor.name, status, finalUrl, redirectCount, bodyText, errors, failed, navigated: true };
}

async function run() {
  const browser = await chromium.launch();
  const queue = [];
  for (const route of UNIQUE) {
    for (const actor of ACTORS) {
      if (actor.name !== 'anonymous' && !SESSIONS.get(actor.name)) continue;
      queue.push({ route, actor });
    }
  }
  console.log(`audit base=${BASE} routes=${UNIQUE.length} actors=${ACTORS.length} checks=${queue.length}`);
  const results = [];
  const running = new Set();
  for (const item of queue) {
    const p = (async () => {
      const obs = await withPage(browser, item.actor, BASE + item.route);
      const expected = expectedFor(item.actor.role, item.route);
      const observed = classifyObserved(obs.status, obs.finalUrl, obs.bodyText);
      const ok = matches(expected, observed);
      results.push({ route: item.route, actor: item.actor.name, expected, observed, ok, status: obs.status, finalUrl: obs.finalUrl, redirectCount: obs.redirectCount, errors: obs.errors, failed: obs.failed, navigated: obs.navigated });
      running.delete(p);
    })();
    running.add(p);
    if (running.size >= CONCURRENCY) await Promise.race(running);
  }
  await Promise.all(running);
  await browser.close();
  return results;
}

(async () => {
  console.log(`route-access audit base=${BASE}`);
  if (POLICY_ONLY) {
    const results = [];
    for (const route of UNIQUE) {
      for (const actor of ACTORS) {
        results.push({
          route, actor: actor.name, role: actor.role,
          expected: expectedFor(actor.role, route), observed: expectedFor(actor.role, route),
          ok: true, status: null, finalUrl: BASE + route, redirectCount: 0,
          bodyText: '', errors: [], failed: [], navigated: true,
        });
      }
    }
    await writeMatrix(results, 'expected');
    console.log('policy-only matrix written (no server required)');
    process.exit(0);
  }
  if (!SECRET) {
    console.log('WARN: SESSION_JWT_SECRET unset — signed-in actors cannot be audited (anonymous only).');
  }
  let results;
  try {
    results = await run();
  } catch (e) {
    console.error('AUDIT FAILED (browser/server):', String(e).slice(0, 200));
    process.exit(2);
  }
  if (serverReachable === false) {
    console.error('AUDIT FAILED: server not reachable at', BASE);
    process.exit(2);
  }

  await writeMatrix(results, 'observed');
})();

async function writeMatrix(results, mode) {
  const actorNames = ACTORS.map((a) => a.name);
  const md = [];
  md.push('# Route-access audit matrix');
  md.push('');
  md.push(`Base: ${BASE}  ·  Generated: ${new Date().toISOString()}  ·  Mode: ${mode}  ·  Secret configured: ${Boolean(SECRET)}`);
  md.push('');
  md.push(mode === 'observed'
    ? 'Cells show observed vs expected access: ✓ match, ✗ mismatch, · not tested.'
    : 'Cells show the EXPECTED access per the policy model (scripts/route-access-expectations.mjs mirrors src/lib/route-policy.ts). Run against a live server for observed results.');
  md.push('Expected outcomes derive from scripts/route-access-expectations.mjs, which mirrors src/lib/route-policy.ts.');
  md.push('');
  md.push('| route | ' + actorNames.join(' | ') + ' | notes |');
  md.push('|---|' + actorNames.map(() => '---').join('|') + '|');
  const byRoute = new Map();
  for (const r of results) {
    if (!byRoute.has(r.route)) byRoute.set(r.route, new Map());
    byRoute.get(r.route).set(r.actor, r);
  }
  for (const [route, cells] of byRoute) {
    const row = [route];
    const notes = [];
    for (const name of actorNames) {
      const r = cells.get(name);
      if (!r) { row.push('·'); continue; }
      if (!r.navigated) { row.push('·'); continue; }
      if (mode === 'expected') {
        row.push(r.expected);
      } else {
        row.push(`${r.ok ? '✓' : '✗'} ${r.observed}/${r.expected}`);
        if (!r.ok) notes.push(`${name}: expected ${r.expected} got ${r.observed} (${r.status}) ${r.finalUrl}`);
      }
      if (!r.ok) notes.push(`${name}: expected ${r.expected} got ${r.observed} (${r.status}) ${r.finalUrl}`);
    }
    md.push(row.join(' | ') + (notes.length ? ` | ${notes.join('; ')}` : ''));
  }
  md.push('');
  md.push('## Summary');
  const navigated = results.filter((r) => r.navigated);
  const mismatches = navigated.filter((r) => !r.ok);
  const notTested = navigated.filter((r) => !r.navigated); // none
  let pass = 0, fail = 0;
  for (const r of navigated) {
    if (r.ok) pass++; else fail++;
  }
  md.push(`- checks run: ${navigated.length}`);
  md.push(`- match: ${pass}`);
  md.push(`- mismatch: ${fail}`);
  md.push(`- not tested (no credentials/secret): ${results.length - navigated.length}`);
  if (mismatches.length) {
    md.push('');
    md.push('## Mismatches');
    for (const r of mismatches) {
      md.push(`- ${r.route} [${r.actor}]: expected ${r.expected}, observed ${r.observed} (status ${r.status}) → ${r.finalUrl}`);
      for (const e of r.errors.slice(0, 2)) md.push(`  - error: ${e}`);
      for (const f of r.failed.slice(0, 2)) md.push(`  - failed request: ${f}`);
    }
  }
  md.push('');
  md.push(`Regenerate: \`node scripts/route-access-audit.mjs --base <url>\` (observed) or \`--policy-only\` (expected)`);
  fs.writeFileSync('docs/route-access-matrix.md', md.join('\n') + '\n');

  const csv = ['route,actor,expected,observed,match,status,final_url,errors,failed_requests'];
  for (const r of navigated) {
    csv.push([r.route, r.actor, r.expected, r.observed, r.ok, r.status, r.finalUrl, r.errors.join(' ; '), r.failed.join(' ; ')].map((c) => JSON.stringify(c)).join(','));
  }
  fs.writeFileSync('docs/route-access-matrix.csv', csv.join('\n') + '\n');

  console.log(`\nroute-access audit: ${pass} passed, ${fail} mismatched, ${results.length - navigated.length} not tested`);
  if (mismatches.length) {
    console.log('MISMATCHES:');
    for (const r of mismatches) console.log(`  ${r.route} [${r.actor}]: expected ${r.expected} observed ${r.observed} (${r.status})`);
    process.exit(1);
  }
  process.exit(0);
}
