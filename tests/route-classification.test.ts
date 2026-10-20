import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { classifyRoute } from '../src/lib/route-policy';

/**
 * Route classification guard.
 *
 * Every page under src/app must classify as public / app / panel. `unknown`
 * means a new route shipped without deciding which navigation chrome it gets
 * — PublicNav (public), BottomNav (app), or PanelShell (panel) — which is how
 * duplicate/conflicting navs happen.
 *
 * When this fails: add the route's prefix to src/lib/public-routes.ts.
 */

const root = resolve(import.meta.dirname, '..');
const appDir = join(root, 'src', 'app');

function segmentsToRoute(segments: string[]): string {
  const clean = segments.filter((s) => !/^\(.*\)$/.test(s));
  return clean.length ? `/${clean.join('/')}` : '/';
}

function collectRoutes(dir: string, segments: string[] = [], out = new Set<string>()): Set<string> {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectRoutes(full, [...segments, entry], out);
      continue;
    }
    if (/^page\.(tsx|ts|jsx|js)$/.test(entry)) out.add(segmentsToRoute(segments));
  }
  return out;
}

test('every page classifies as public, app, or panel (never unknown)', () => {
  const routes = collectRoutes(appDir);
  assert.ok(routes.size > 50, 'no routes discovered - test would pass vacuously');

  const unknown = [...routes].filter((r) => {
    // A dynamic first segment has no static prefix to classify; concrete
    // requests such as /agency/pending are covered by the panel tests.
    if (r.startsWith('/[')) return false;
    // Dynamic segments classify by their static prefix ([id] etc. stripped).
    const staticPart = `/${r.split('/').filter((s) => s && !s.startsWith('[') && !s.startsWith('(')).join('/')}`;
    return classifyRoute(staticPart === '/' ? '/' : staticPart.replace(/\/$/, '') || '/') === 'unknown';
  });

  assert.deepEqual(
    unknown,
    [],
    `UNCLASSIFIED routes (add a prefix to src/lib/public-routes.ts):\n${unknown.map((r) => `  ?  ${r}`).join('\n')}`,
  );
});

test('spot-checks: known routes classify correctly', () => {
  const cases: Array<[string, string]> = [
    ['/', 'public'],
    ['/about', 'public'],
    ['/services/food', 'public'],
    ['/services/bus-service', 'public'],
    ['/track', 'public'],
    ['/track/abc123xyz', 'public'],
    ['/hotels', 'app'],
    ['/listings/abc', 'public'],
    ['/blog/hello', 'public'],
    ['/contact', 'public'],
    ['/faq', 'public'],
    ['/terms', 'public'],
    ['/privacy', 'public'],
    ['/cookie-policy', 'public'],
    ['/gallery', 'public'],
    ['/offers', 'public'],
    ['/user/dashboard', 'app'],
    ['/bus', 'app'],
    ['/food', 'app'],
    ['/games', 'app'],
    ['/esim', 'public'],
    ['/gift-cards', 'public'],
    ['/profile/wallet', 'app'],
    ['/checkout', 'app'],
    ['/chat/1', 'app'],
    ['/admin/dashboard', 'panel'],
    ['/admin/payments', 'panel'],
    ['/agency/dashboard', 'panel'],
    ['/vendor/dashboard', 'panel'],
    ['/driver/dashboard', 'panel'],
    ['/agent/dashboard', 'panel'],
    ['/hotel/dashboard', 'panel'],
    ['/handyman/dashboard', 'panel'],
    ['/nanny/dashboard', 'panel'],
    ['/realtor/dashboard', 'panel'],
    ['/creator/dashboard', 'panel'],
    ['/dispatch/dashboard', 'panel'],
    ['/ledger/dashboard', 'panel'],
    ['/station/dashboard', 'panel'],
    ['/driver/login', 'panel'],
  ];
  for (const [path, want] of cases) {
    assert.equal(classifyRoute(path), want, `${path} should be ${want}`);
  }
});
