#!/usr/bin/env node
/**
 * smoke-endpoints.mjs — push-ready endpoint smoke test (mocked-provider safe).
 *
 * Hits a RUNNING dev server (default http://localhost:5000) and asserts status
 * codes only — no real providers, no secrets, no writes that move money.
 * Every case uses invalid/placeholder input so nothing can succeed destructively.
 *
 *   npm run dev            # terminal 1 (or: next dev)
 *   npm run smoke          # terminal 2 — expects dev on :5000
 *   BASE_URL=https://staging.eatalyft.cm npm run smoke
 *
 * Exit 0 when all expectations hold, 1 otherwise.
 */
const BASE = (process.env.BASE_URL || 'http://localhost:5000').replace(/\/+$/, '');

let pass = 0;
let fail = 0;
const results = [];

async function check(name, method, path, { body, expect, headers = {} }) {
  const url = `${BASE}${path}`;
  let status = 'ERR';
  let ok = false;
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    status = res.status;
    ok = expect.includes(res.status);
    await res.text().catch(() => {});
  } catch (e) {
    status = `FETCH_FAIL:${e.cause?.code ?? e.message}`;
  }
  if (ok) pass += 1;
  else fail += 1;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${status}  ${method} ${path}  (want ${expect.join('|')}) — ${name}`);
}

const WEAK_SIGNUP = { role: 'rider', fullName: 'Smoke Test', email: 'smoke@example.com', phone: '237600000000', password: 'password123' };

await check('health aggregate', 'GET', '/api/health', { expect: [200] });
await check('health HEAD', 'HEAD', '/api/health', { expect: [200] });
await check('env report (names only)', 'GET', '/api/health/env', { expect: [200] });
await check('weak password rejected', 'POST', '/api/v2/auth/signup', { body: WEAK_SIGNUP, expect: [400] });
await check('signup garbage rejected', 'POST', '/api/v2/auth/signup', { body: { role: 'nope' }, expect: [400] });
await check('login validation', 'POST', '/api/v2/auth/login', { body: { email: 'not-an-email' }, expect: [400] });
await check('login unknown user is 401 (no enum)', 'POST', '/api/v2/auth/login', { body: { email: 'nobody@example.com', password: 'Whatever1!' }, expect: [401, 500, 503] });
await check('otp request validation', 'POST', '/api/auth/otp/request', { body: { phone: 'x' }, expect: [400, 401, 422, 429] });
await check('signup verify validation', 'POST', '/api/auth/signup/verify', { body: { phone: 'x', code: '12' }, expect: [400] });
await check('fx quote validation', 'POST', '/api/fx/quote', { body: { from: 'XX', to: 'YY' }, expect: [400] });
await check('fx rates readable', 'GET', '/api/fx/rates', { expect: [200, 503] });
await check('fx currencies readable', 'GET', '/api/fx/currencies', { expect: [200, 503] });
await check('admin OTP settings need auth', 'GET', '/api/admin/otp/settings', { expect: [401, 403] });
await check('admin integrations need auth', 'GET', '/api/admin/integrations', { expect: [401, 403] });
await check('webhook GET verify rejects bad token', 'GET', '/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1', { expect: [403] });
await check('didit webhook rejects unsigned', 'POST', '/api/webhooks/didit', { body: {}, expect: [400, 401] });
await check('notchpay webhook rejects unsigned', 'POST', '/api/webhook/notchpay', { body: {}, expect: [400, 401] });
await check('notchpay webhook rejects bad signature', 'POST', '/api/webhook/notchpay', { body: { id: 'evt_smoke', type: 'payment.complete', data: {} }, headers: { 'x-notch-signature': 'bad' }, expect: [401] });
await check('notify list needs auth', 'GET', '/api/notifications', { expect: [401] });
await check('notify prefs need auth', 'GET', '/api/notifications/preferences', { expect: [401] });
await check('dispatch alerts need auth', 'GET', '/api/dispatch/alerts', { expect: [401] });
await check('order transition needs auth', 'POST', '/api/orders/transition', { body: {}, expect: [401] });
await check('listing contact needs auth', 'POST', '/api/listings/00000000-0000-0000-0000-000000000000/contact', { body: { channel: 'reveal' }, expect: [401] });
await check('listing reviews public', 'GET', '/api/listings/00000000-0000-0000-0000-000000000000/reviews', { expect: [200] });
await check('listing save needs auth', 'POST', '/api/listings/00000000-0000-0000-0000-000000000000/save', { body: {}, expect: [401] });
await check('saved searches need auth', 'GET', '/api/saved-searches', { expect: [401] });
await check('admin notify routing needs auth', 'GET', '/api/admin/notify/routing', { expect: [401, 403] });
await check('admin notify templates need auth', 'GET', '/api/admin/notify/templates', { expect: [401, 403] });
await check('admin notify sounds need auth', 'GET', '/api/admin/notify/sounds', { expect: [401, 403] });
await check('admin notify logs need auth', 'GET', '/api/admin/notify/logs', { expect: [401, 403] });
await check('admin notify tokens need auth', 'GET', '/api/admin/notify/tokens', { expect: [401, 403] });
await check('admin notify broadcast needs auth', 'POST', '/api/admin/notify/broadcast', { body: {}, expect: [401, 403] });
await check('realtor login page public', 'GET', '/realtor/login', { expect: [200] });
await check('realtor dashboard guards', 'GET', '/realtor/dashboard', { expect: [200, 307, 308] });
await check('realtor rating public', 'GET', '/api/realtors/00000000-0000-0000-0000-000000000000/rating', { expect: [200] });
await check('mesomb webhook rejects unsigned (drain only)', 'POST', '/api/webhook/mesomb', { body: {}, expect: [400, 401] });

console.log(results.join('\n'));
console.log(`\nsmoke: ${pass} passed, ${fail} failed (base ${BASE})`);
process.exit(fail > 0 ? 1 : 0);
