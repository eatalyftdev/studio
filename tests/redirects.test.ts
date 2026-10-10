import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CATCH_ALL,
  PENDING_LINKS,
  collectPublicFiles,
  collectRoutes,
  resolveTarget,
} from '../scripts/link-resolution.mjs';

/**
 * Runtime redirect regression tests.
 *
 * `npm run check:links` never sees these: it walks `src/` for href strings and
 * stops at the source, so it cannot know whether the *destination* of a redirect
 * in next.config.js actually exists. A redirect whose target 404s is therefore
 * invisible to every other gate in the repo - which is how the 18 pre-launch
 * redirects were added with no automated check behind them.
 *
 * These tests load the real next.config.js (with Sentry stubbed, as
 * sourcemap-deletion-scope.test.ts does) and assert on the redirects Next will
 * actually hand to the router, so a typo in a target, a dropped route parameter
 * or a redirect put after a catch-all fails here instead of in production.
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

interface Redirect {
  source: string;
  destination: string;
  permanent: boolean;
  has?: unknown;
}

/**
 * Load next.config.js with @sentry/nextjs stubbed so we get the real config
 * object without running Sentry or webpack. The runner gives each file its own
 * process, so patching Module._load here cannot leak into other test files.
 */
async function loadConfig(): Promise<Record<string, unknown>> {
  const require_ = createRequire(join(root, 'package.json'));
  const Module = require_('node:module') as {
    _load: (request: string, ...rest: unknown[]) => unknown;
  };
  const originalLoad = Module._load;
  const savedEnv = { ...process.env };

  Module._load = function patched(request: string, ...rest: unknown[]) {
    if (request === '@sentry/nextjs') {
      return { withSentryConfig: (cfg: unknown) => cfg };
    }
    return originalLoad.call(this, request, ...rest);
  };

  try {
    const withSentry = require_(join(root, 'next.config.js')) as
      | Record<string, unknown>
      | ((cfg: unknown) => Record<string, unknown>);
    const loaded =
      typeof withSentry === 'function'
        ? (withSentry as (cfg: unknown) => Record<string, unknown>)({})
        : withSentry;
    const redirects = await (loaded as { redirects?: () => Promise<Redirect[]> }).redirects?.();
    if (!Array.isArray(redirects)) {
      throw new Error('next.config.js did not expose an array from redirects()');
    }
    return { redirects };
  } finally {
    Module._load = originalLoad;
    for (const k of Object.keys(process.env)) {
      if (!(k in savedEnv)) delete process.env[k];
    }
    Object.assign(process.env, savedEnv);
    for (const k of Object.keys(require_.cache)) delete require_.cache[k];
  }
}

/** Named parameters in a Next pattern, including the catch-all modifier. */
function paramNames(pattern: string): string[] {
  const names: string[] = [];
  const re = /:([A-Za-z_][A-Za-z0-9_]*)(\*|\+)?|\{([^}]+)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(pattern)) !== null) names.push((m[1] ?? m[3]) + (m[2] ?? ''));
  return names;
}

/** True when a pattern is a catch-all that matches everything below it. */
function isCatchAll(pattern: string): boolean {
  return CATCH_ALL.test(pattern);
}

const pathnameOf = (value: string): string => {
  const scheme = value.indexOf('://');
  if (scheme === -1) return value.split('?')[0].split('#')[0];
  // absolute URL - take the path, ignoring scheme://host
  const afterScheme = value.slice(scheme + 3);
  const slash = afterScheme.indexOf('/');
  return slash === -1 ? '/' : afterScheme.slice(slash).split('?')[0].split('#')[0];
};

const isAbsoluteUrl = (value: string): boolean => /^https?:\/\//i.test(value);

let redirects: Redirect[];

test('next.config.js exports a non-empty redirects array', async () => {
  redirects = (await loadConfig()).redirects as Redirect[];
  assert.ok(Array.isArray(redirects), 'redirects() must return an array');
  assert.ok(redirects.length > 0, 'redirects() returned nothing - the loader is probably broken');
});

test('every source and destination is a valid route or absolute URL', async () => {
  const cfg = await loadConfig();
  const list = cfg.redirects as Redirect[];
  const bad: string[] = [];

  for (const r of list) {
    for (const key of ['source', 'destination'] as const) {
      const value = r[key];
      const ok = typeof value === 'string' && (value.startsWith('/') || isAbsoluteUrl(value));
      if (!ok) bad.push(`${key}=${JSON.stringify(value)}`);
    }
  }

  assert.deepEqual(bad, [], `malformed source/destination values: ${bad.join(', ')}`);
});

test('permanent is an explicit boolean on every redirect', async () => {
  const cfg = await loadConfig();
  const list = cfg.redirects as Redirect[];
  const bad: string[] = [];

  // A missing `permanent` silently defaults to 307 in Next, so an author who
  // meant 308 gets 307 and URL ranking is never transferred. Catch it here.
  for (const { source, permanent } of list) {
    if (typeof permanent !== 'boolean') bad.push(`${source}: permanent=${JSON.stringify(permanent)}`);
  }

  assert.deepEqual(bad, [], `permanent must be an explicit true (308) or false (307):\n${bad.join('\n')}`);
});

test('no redirect target is a pending or dead route', async () => {
  const cfg = await loadConfig();
  const list = cfg.redirects as Redirect[];
  const routes = collectRoutes(join(root, 'src', 'app'));
  const publicFiles = collectPublicFiles(join(root, 'public'));
  const bad: string[] = [];

  for (const { source, destination } of list) {
    // A redirect that points at a declared-pending path redirects the user to a
    // known-broken page - the one thing a redirect should never do.
    for (const pending of PENDING_LINKS.keys()) {
      if (pathnameOf(destination).replace(/\/+$/, '') === pending.replace(/\/+$/, '')) {
        bad.push(`${source} -> ${destination} targets pending link ${pending}`);
      }
    }
    // Relative destinations must actually resolve. Absolute URLs (the
    // http->https and www->apex upgrades) cannot be checked offline.
    if (isAbsoluteUrl(destination)) continue;
    const resolved = resolveTarget(destination, routes, publicFiles);
    if (resolved === false) {
      bad.push(`${source} -> ${destination} does not resolve to a route or public file`);
    }
  }

  assert.deepEqual(bad, [], `redirect targets that do not resolve:\n${bad.join('\n')}`);
});

test('route parameters are forwarded unchanged, or the redirect will not substitute', async () => {
  const cfg = await loadConfig();
  const list = cfg.redirects as Redirect[];
  const bad: string[] = [];

  // `source: '/x/:id' -> destination: '/y/:idx'` is a silent 404: Next cannot
  // resolve :idx, so the user lands on a path containing a literal ':idx'.
  for (const { source, destination } of list) {
    const from = paramNames(source);
    const to = paramNames(destination);
    const missing = from.filter((p) => !to.includes(p));
    const extra = to.filter((p) => !from.includes(p));
    if (missing.length) bad.push(`${source} -> ${destination} drops parameter(s): ${missing.join(', ')}`);
    if (extra.length) bad.push(`${source} -> ${destination} introduces parameter(s) with no source: ${extra.join(', ')}`);
  }

  assert.deepEqual(bad, [], `parameter mismatches:\n${bad.join('\n')}`);
});

test('no trailing-slash mismatch between source and destination', async () => {
  const cfg = await loadConfig();
  const list = cfg.redirects as Redirect[];
  const bad: string[] = [];

  // Next can canonicalise trailing slashes, and a mismatch here either loops
  // (source /foo/ -> /foo/ which then redirects again) or drops the canonical
  // form the site links to.
  for (const { source, destination } of list) {
    const s = pathnameOf(source);
    const d = pathnameOf(destination);
    const sTrailing = s.length > 1 && s.endsWith('/');
    const dTrailing = d.length > 1 && d.endsWith('/');
    if (sTrailing !== dTrailing) bad.push(`${source} -> ${destination}`);
  }

  assert.deepEqual(bad, [], `trailing-slash mismatches:\n${bad.join('\n')}`);
});

test('no redirect points at itself, and no source is declared twice', async () => {
  const cfg = await loadConfig();
  const list = cfg.redirects as Redirect[];

  // Only relative destinations are checked: the two `/:path*` entries are
  // http->https and www->apex upgrades, which change the scheme/host and leave
  // the path alone. Comparing paths alone there would report a loop where the
  // redirect is doing exactly what it should.
  const selfLoops = list.filter(
    ({ source, destination }) =>
      !isAbsoluteUrl(destination) && pathnameOf(source) === pathnameOf(destination),
  );
  assert.deepEqual(
    selfLoops.map((r) => r.source),
    [],
    `a redirect whose source and destination are the same is an infinite loop:\n${selfLoops.map((r) => r.source).join('\n')}`,
  );

  // Identity is source + has, not source alone: the two `/:path*` entries are
  // the http->https and www->apex upgrades, which legitimately share a source
  // and differ only in their matching condition.
  const seen = new Map<string, number>();
  for (const r of list) {
    const key = `${r.source} ${JSON.stringify(r.has ?? null)}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  const duplicated = [...seen].filter(([, n]) => n > 1).map(([s]) => s);
  assert.deepEqual(duplicated, [], `duplicate redirect sources (only the first wins):\n${duplicated.join('\n')}`);
});

test('no unconditional catch-all shadows a more specific redirect declared after it', async () => {
  const cfg = await loadConfig();
  const list = cfg.redirects as Redirect[];
  const bad: string[] = [];

  // Next applies the FIRST matching redirect. Putting `source: '/:path*'`
  // (with no `has` guard) before a specific entry makes the specific entry dead
  // code, and nothing warns about it.
  let unconditionalCatchAll: string | null = null;
  for (const r of list) {
    if (isCatchAll(r.source) && !r.has) {
      if (unconditionalCatchAll === null) unconditionalCatchAll = r.source;
      continue;
    }
    if (unconditionalCatchAll !== null && !isCatchAll(r.source)) {
      bad.push(`${r.source} is unreachable: unconditional ${unconditionalCatchAll} comes first`);
    }
  }

  assert.deepEqual(bad, [], `unreachable redirects:\n${bad.join('\n')}`);
});

test('no redirect cycle between two paths', async () => {
  const cfg = await loadConfig();
  const list = cfg.redirects as Redirect[];
  const targets = new Map<string, string>();
  for (const r of list) targets.set(pathnameOf(r.source).replace(/\/+$/, ''), pathnameOf(r.destination).replace(/\/+$/, ''));

  const cycles: string[] = [];
  for (const [from, to] of targets) {
    if (from !== to && targets.get(to) === from) cycles.push(`${from} <-> ${to}`);
  }
  assert.deepEqual(cycles, [], `mutual redirect cycles:\n${cycles.join('\n')}`);
});
