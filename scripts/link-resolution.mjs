/**
 * Shared internal-link resolution.
 *
 * Extracted from scripts/check-links.mjs so the link checker and
 * tests/redirects.test.ts resolve URLs through exactly the same rules. A test
 * that reimplements this by hand silently drifts from the checker and starts
 * vouching for links the checker would still reject.
 */

import { readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** A route segment that is dynamic: [param] or :param. */
export const dynamicSeg = /\[[^\]]+\]|:[^/]+/;

/** Next-style catch-all marker. */
export const CATCH_ALL = /:.*\*|:.*\+|^\.\.\.|\[\.\.\./;

/*
 * PENDING LINKS - destinations that are deliberate, not broken.
 *
 * Use this for a feature whose page has not shipped, or a URL that only ever
 * resolves at runtime. Listing one here keeps check:links green without hiding
 * it: every run reports how many are outstanding.
 *
 * Deliberately NOT an allowlist you can grow freely: entries are Map values
 * keyed by the URL so each one must carry a written reason, and
 * tests/nav-hrefs-resolve.test.ts applies the same "may only SHRINK" guard to
 * its own ledger - a stale entry there fails the suite. Treat that as the
 * backstop and keep this list short.
 *
 * Empty as of the pre-launch link cleanup: the 21 broken links were resolved by
 * repointing their hrefs at real routes (/terms, /contact, /faq, /vendor/signup,
 * /user/login, /creator/*), with next.config.js redirects keeping the original
 * URLs alive.
 */
export const PENDING_LINKS = new Map([
  // '/route-that-does-not-exist-yet': 'blocked on <page> - remove when it ships',
]);

export function isPendingLink(raw) {
  const target = raw.split('?')[0].split('#')[0];
  return PENDING_LINKS.has(target) || PENDING_LINKS.has(target.replace(/\/+$/, ''));
}

/** Recursively list every file under dir. */
export function walk(dir) {
  const out = [];
  try {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (entry.startsWith('.')) continue;
      if (statSync(full).isDirectory()) out.push(...walk(full));
      else out.push(full);
    }
  } catch {
    /* dir missing */
  }
  return out;
}

/** Convert an app dir absolute path into a route string. */
function toRoute(dir, appDir) {
  const segments = dir
    .replace(appDir, '')
    .split(/[\\/]/)
    .filter((s) => s && !(s.startsWith('(') && s.endsWith(')')));
  return '/' + segments.join('/');
}

/** Route strings for every page/layout/route/not-found under appDir. */
export function collectRoutes(appDir) {
  const routes = new Set();
  for (const file of walk(appDir)) {
    const name = file.split(/[\\/]/).pop();
    if (name === 'page.tsx' || name === 'layout.tsx' || name === 'route.ts' || name === 'not-found.tsx' || name === 'opengraph-image.tsx') {
      routes.add(toRoute(dirname(file), appDir));
    }
  }
  return routes;
}

/** Every served path under publicDir, relative to it. */
export function collectPublicFiles(publicDir) {
  const files = new Set();
  for (const file of walk(publicDir)) {
    files.add(file.replace(publicDir, '').split('\\').join('/') || '/');
  }
  return files;
}

/**
 * True if a literal or dynamic route exists for this target.
 * Returns null when the target is out of scope (computed, or not root-relative).
 */
export function resolveTarget(raw, routes, publicFiles) {
  let target = raw.split('?')[0].split('#')[0];
  if (!target.startsWith('/')) return null;
  if (target.includes('${')) return null; // build-time computed

  // dynamic target (e.g. /handyman/[proId]/portfolio) - verify a dynamic route
  // exists beneath the same literal prefix
  if (dynamicSeg.test(target)) {
    const prefix =
      '/' +
      target
        .split('/')
        .filter(Boolean)
        .reduce((acc, s) => {
          if (dynamicSeg.test(s)) return acc;
          return [...acc, s];
        }, [])
        .join('/');
    for (const r of routes) {
      if (r === prefix || r.startsWith(prefix + '/')) return true;
    }
    return false;
  }

  const clean = target.replace(/\/+$/, '');
  if (routes.has(clean) || routes.has(clean + '/')) return true;
  if (publicFiles.has(clean)) return true;

  // data-driven path (e.g. /track/abc123) - OK when an ancestor route exists as
  // a literal prefix and a dynamic child is registered
  const parts = clean.split('/').filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const prefix = '/' + parts.slice(0, i).join('/');
    if (!routes.has(prefix)) continue;
    for (const r of routes) {
      if (r.startsWith(prefix + '/') && dynamicSeg.test(r)) return true;
    }
  }
  return false;
}
