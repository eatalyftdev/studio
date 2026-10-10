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
 *
 * Resolution rules live in ./link-resolution.mjs so tests/redirects.test.ts
 * resolves URLs through exactly the same logic.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PENDING_LINKS,
  collectPublicFiles,
  collectRoutes,
  isPendingLink,
  resolveTarget,
  walk,
} from './link-resolution.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const APP_DIR = join(root, 'src', 'app');
const PUBLIC_DIR = join(root, 'public');
const SRC_DIR = join(root, 'src');

const ignoredPrefixes = ['http:', 'https:', 'mailto:', 'tel:', 'whatsapp:', '//', 'data:', 'blob:', 'javascript:', '/api/', '/_next/', '/static/'];

const routes = collectRoutes(APP_DIR);
const publicFiles = collectPublicFiles(PUBLIC_DIR);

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

    const resolved = resolveTarget(value, routes, publicFiles);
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
