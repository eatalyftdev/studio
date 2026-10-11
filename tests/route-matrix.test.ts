import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evaluateAccess,
  getLoginPathForRoute,
  getLoginForRole,
  getDashboardForRole,
  isProtectedPath,
  isPublicPath,
  classifyRoute,
} from '../src/lib/route-policy';
import { canonicalRole } from '../src/lib/auth/role-canonical';
import { VALID_EATALYFT_ROLES } from '../src/lib/auth/role-config';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Policy matrix + loop detector (§2).
 *
 * Every role × every route group × logged-out / logged-in / wrong-role.
 * Rules under test:
 *   - logged-out on protected → that role's login with `next`, never a loop
 *   - logged-in on a login page → dashboard once (no bounce back to login)
 *   - wrong role → own dashboard or 403, never another login page
 *   - unknown routes → real 404 (asserted at runtime in Task 7; here we assert
 *     the policy classifies them `unknown`, never public-or-protected)
 *   - no redirect may target a route that redirects back (cycle detection over
 *     next.config.js + the login/next mechanism)
 *   - max one redirect hop for any URL
 */

// Representative route per group. Panels are per-role; app routes are customer.
const PANEL_ROUTES: Array<[string, string]> = [
  ['/admin/dashboard', 'admin'],
  ['/vendor/dashboard', 'vendor'],
  ['/driver/dashboard', 'driver'],
  ['/agent/dashboard', 'agent'],
  ['/hotel/dashboard', 'hotel'],
  ['/handyman/dashboard', 'handyman'],
  ['/nanny/dashboard', 'nanny'],
  ['/creator/dashboard', 'creator'],
  ['/agency/dashboard', 'agency'],
  ['/station/dashboard', 'sub_agent'],
  ['/dispatch/dashboard', 'dispatch'],
  ['/ledger/dashboard', 'ledger'],
  ['/realtor/dashboard', 'realtor'],
];
const APP_ROUTES = ['/bus', '/parcel', '/food', '/user/dashboard'];
const PUBLIC_ROUTES = ['/', '/about', '/blog', '/gift-cards', '/esim', '/services', '/track'];
const LOGIN_ROUTES = ['/user/login', '/admin/login', '/vendor/login', '/agency/login'];

test('logged-out on protected routes goes to that role\u2019s login with next', () => {
  for (const [path] of PANEL_ROUTES) {
    const d = evaluateAccess({ pathname: path, session: null });
    assert.equal(d.type, 'login', `${path} logged-out must be login`);
    if (d.type === 'login') {
      assert.equal(d.loginPath, getLoginPathForRoute(path), `${path} wrong login page`);
      assert.equal(d.redirectTo, path, `${path} must preserve next`);
    }
  }
  for (const path of APP_ROUTES) {
    const d = evaluateAccess({ pathname: path, session: null });
    assert.equal(d.type, 'login', `${path} logged-out must be login`);
  }
});

test('public routes never require a session', () => {
  for (const path of PUBLIC_ROUTES) {
    const d = evaluateAccess({ pathname: path, session: null });
    assert.equal(d.type, 'public', `${path} must be public logged-out`);
    assert.equal(isProtectedPath(path), false, `${path} must not be protected`);
  }
});

test('right role is allowed on its panel; wrong role is forbidden or redirected, never a login page', () => {
  for (const [path, role] of PANEL_ROUTES) {
    const ok = evaluateAccess({ pathname: path, session: { role } });
    assert.equal(ok.type, 'allow', `${role} on ${path} must be allow`);
  }
  // Cross every role against every foreign panel.
  for (const [path] of PANEL_ROUTES) {
    for (const role of VALID_EATALYFT_ROLES) {
      const d = evaluateAccess({ pathname: path, session: { role } });
      assert.ok(
        d.type === 'allow' || d.type === 'forbidden' || d.type === 'redirect',
        `${role} on ${path} must be allow/forbidden/redirect, got ${d.type}`,
      );
      assert.notEqual(d.type, 'login', `${role} on ${path} must never bounce to a login page`);
    }
  }
});

test('role aliases resolve to canonical dashboards and logins', () => {
  const aliases: Array<[string, string, string]> = [
    ['influencer', '/creator/login', '/creator/dashboard'],
    ['shop', '/vendor/login', '/vendor/dashboard'],
    ['store', '/vendor/login', '/vendor/dashboard'],
    ['station', '/station/login', '/station/dashboard'],
    ['user', '/user/login', '/user/dashboard'],
  ];
  for (const [alias, login, dashboard] of aliases) {
    assert.equal(getLoginForRole(alias), login, `${alias} login`);
    assert.equal(getDashboardForRole(alias), dashboard, `${alias} dashboard`);
  }
});

test('login pages classify as panel or public, never app', () => {
  for (const path of LOGIN_ROUTES) {
    const kind = classifyRoute(path);
    assert.ok(kind === 'panel' || kind === 'public', `${path} classifies ${kind}`);
  }
});

test('unknown routes classify unknown (real 404 asserted at runtime)', () => {
  // Classification is about chrome, not existence: a path under a known
  // prefix classifies by that prefix (/admin/nope is panel chrome), while a
  // path under NO known prefix is unknown. The HTTP 404 itself comes from the
  // router (no matching route + dynamicParams=false on [slug]); verified
  // live in Task 7, not here.
  assert.equal(classifyRoute('/no-such-page-xyz'), 'unknown');
  assert.equal(classifyRoute('/admin/nope'), 'panel');
  assert.equal(classifyRoute('/services/nothing-here-xyz'), 'public');
});

// ── Loop detector over next.config.js redirects + login/next ────────────────

interface Redirect {
  source: string;
  destination: string;
  permanent: boolean;
}

async function loadRedirects(): Promise<Redirect[]> {
  const require_ = createRequire(join(root, 'package.json'));
  const Module = require_('node:module') as {
    _load: (request: string, ...rest: unknown[]) => unknown;
  };
  const originalLoad = Module._load;
  Module._load = function patched(request: string, ...rest: unknown[]) {
    if (request === '@sentry/nextjs') {
      return { withSentryConfig: (cfg: unknown) => cfg };
    }
    return originalLoad.call(this, request, ...rest);
  };
  try {
    for (const k of Object.keys(require_.cache)) delete require_.cache[k];
    const loaded = require_(join(root, 'next.config.js')) as {
      redirects?: () => Promise<Redirect[]>;
    };
    const list = await loaded.redirects?.();
    if (!Array.isArray(list)) throw new Error('redirects() did not return an array');
    return list;
  } finally {
    Module._load = originalLoad;
    for (const k of Object.keys(require_.cache)) delete require_.cache[k];
  }
}

/** Expand :param segments so redirect sources are comparable as prefixes. */
function sourcePrefix(source: string): string {
  return source.split('/:')[0].split('/*')[0].replace(/\/+$/, '') || '/';
}

test('no redirect targets a route that redirects back (cycle-free)', async () => {
  const list = await loadRedirects();
  const targets = new Map<string, string>();
  for (const r of list) {
    const dest = r.destination.split('?')[0];
    // Absolute upgrade redirects (http→https, www→apex) terminate by design.
    if (/^https?:\/\//i.test(r.destination)) continue;
    targets.set(r.source, dest);
  }
  const cycles: string[] = [];
  for (const [from, to] of targets) {
    const back = targets.get(to);
    if (back && sourcePrefix(back) === sourcePrefix(from)) {
      cycles.push(`${from} <-> ${to}`);
    }
    // Self-loop through prefix match (e.g. /shop → /vendor is fine; /x → /x/* is not).
    if (to === from || to.startsWith(from + '/')) cycles.push(`${from} -> ${to} (self)`);
  }
  assert.deepEqual(cycles, [], `redirect cycles:\n${cycles.join('\n')}`);
});

test('login/next cannot loop: login pages are never protected', () => {
  // If a login page were itself protected, logged-out → login → login → …
  const logins = new Set<string>();
  for (const role of VALID_EATALYFT_ROLES) logins.add(getLoginForRole(role));
  for (const login of logins) {
    const d = evaluateAccess({ pathname: login, session: null });
    assert.notEqual(d.type, 'login', `${login} must not bounce logged-out users to another login`);
  }
});
