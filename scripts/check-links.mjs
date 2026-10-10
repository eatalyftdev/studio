#!/usr/bin/env node
/**
 * @fileOverview EataLyft — Static internal link checker.
 *
 * Verifies every root-relative internal URL found in .tsx/.ts source files
 * resolves to a real route under src/app or a real file under public/.
 * Dynamic segments ([param], :param) are treated as valid if a dynamic
 * route is registered beneath the same prefix. Zero dependencies.
 *
 * Usage: node scripts/check-links.mjs  (exit 0 = all good)
 */

import { readFileSync } from 'node:fs';
import { readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const APP_DIR = join(root, 'src', 'app');
const PUBLIC_DIR = join(root, 'public');
const SRC_DIR = join(root, 'src');

const ignoredPrefixes = ['http:', 'https:', 'mailto:', 'tel:', 'whatsapp:', '//', 'data:', 'blob:', 'javascript:', '/api/', '/_next/', '/static/'];

/*
 * PENDING LINKS - destinations that are deliberate, not broken.
 *
 * Use this for a feature whose page has not shipped, or a URL that only ever
 * resolves at runtime. Listing one here keeps this script green without hiding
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
const PENDING_LINKS = new Map([
  // '/route-that-does-not-exist-yet': 'blocked on <page> - remove when it ships',
]);

function isPendingLink(raw) {
  const target = raw.split('?')[0].split('#')[0];
  return PENDING_LINKS.has(target) || PENDING_LINKS.has(target.replace(/\/+$/, ''));
}

function walk(dir) {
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
function toRoute(dir) {
  const segments = dir
    .replace(APP_DIR, '')
    .split(/[\\/]/)
    .filter((s) => s && !(s.startsWith('(') && s.endsWith(')')));
  return '/' + segments.join('/');
}

const routes = new Set();
for (const file of walk(APP_DIR)) {
  const name = file.split(/[\\/]/).pop();
  if (name === 'page.tsx' || name === 'layout.tsx' || name === 'route.ts' || name === 'not-found.tsx' || name === 'opengraph-image.tsx') {
    routes.add(toRoute(dirname(file)));
  }
}

const publicFiles = new Set();
for (const file of walk(PUBLIC_DIR)) {
  publicFiles.add(file.replace(PUBLIC_DIR, '').split('\\').join('/') || '/');
}

const dynamicSeg = /\[[^\]]+\]|:[^/]+/;

/** True if a literal or dynamic route exists for this target. */
function resolveTarget(raw) {
  let target = raw.split('?')[0].split('#')[0];
  if (!target.startsWith('/')) return null;

  if (target.includes('${')) return null; // build-time computed

  // dynamic target (e.g. /handyman/[proId]/portfolio) — verify a dynamic route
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

  let clean = target.replace(/\/+$/, '');
  if (routes.has(clean) || routes.has(clean + '/')) return true;
  if (publicFiles.has(clean)) return true;

  // data-driven path (e.g. /track/abc123, /bus/xyz/book) — OK when an ancestor
  // route exists as a literal prefix and a dynamic child is registered
  {
    const parts = clean.split('/').filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      const prefix = '/' + parts.slice(0, i).join('/');
      if (!routes.has(prefix)) continue;
      for (const r of routes) {
        if (r.startsWith(prefix + '/') && dynamicSeg.test(r)) return true;
      }
    }
  }
  return false;
}

let issues = 0;
let checked = 0;
let pending = 0;

for (const file of walk(SRC_DIR)) {
  if (!/\.(tsx?|mjs)$/.test(file)) continue;
  const text = readFileSync(file, 'utf8');

  const candidates = new Set();
  const re = /(?:href|url|canonical|destination)\s*[=:]\s*["'`]([^"'`]{2,})["'`]/g;
  let m;
  while ((m = re.exec(text)) !== null) candidates.add(m[1]);

  for (const raw of candidates) {
    let value = raw;
    if (value.startsWith('${')) value = value.replace(/^\$\{[^}]*\/\}/, '/');
    if (ignoredPrefixes.some((i) => value.startsWith(i))) continue;
    if (!value.startsWith('/')) continue;
    if (/^\$/.test(value)) continue;

    const resolved = resolveTarget(value);
    if (resolved === null) continue;
    if (resolved === false) {
      if (isPendingLink(raw)) {
        pending += 1;
        continue;
      }
      issues += 1;
      console.log(`  BROKEN  ${file.replace(root + '\\', '').split('\\').join('/')}  ->  ${raw}`);
    } else {
      checked += 1;
    }
  }
}

console.log(`\nChecked ${checked} internal URL(s).`);
if (pending > 0) {
  console.log(
    `Skipped ${pending} pending link(s) declared in PENDING_LINKS. ` +
      `They are unresolved on purpose - shrink that list as pages ship, never grow it.`,
  );
  for (const [route, reason] of PENDING_LINKS) console.log(`  pending  ${route}  -  ${reason}`);
}
if (issues) {
  console.log(`Found ${issues} broken internal link(s).`);
  process.exit(1);
}
if (pending > 0) {
  console.log(`All other internal links resolve (${pending} pending).`);
} else {
  console.log('All internal links resolve. No broken links.');
}