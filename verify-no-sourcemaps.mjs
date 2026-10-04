#!/usr/bin/env node
/**
 * Build guard: FAIL if any source map survives into the deployed static output.
 *
 * Why this exists
 * ---------------
 * next.config.js sets `productionBrowserSourceMaps: true` so webpack emits maps
 * for Sentry to upload, and `sourcemaps.deleteSourcemapsAfterUpload` so the
 * Sentry plugin removes them afterwards. If either half silently stops
 * working, every `.map` file stays in `.next/static` and Vercel serves it -
 * exposing the original TypeScript/JSX of the whole application, including
 * internal route structure and comment-level detail.
 *
 * That failure is invisible in a normal build: it still succeeds, it just ships
 * source. So this check runs as the last step of the build and exits non-zero
 * when anything is left behind.
 *
 * Scope: `.next/static` ONLY - that is the public client output Vercel serves.
 *
 * `.next/server` is deliberately NOT scanned. Its maps are required on disk:
 * Next writes `.nft.json` trace files listing the server chunk maps, and
 * Vercel's output packaging lstat's every traced file. Deleting or guarding
 * them breaks the deployment (ENOENT on '.next/server/chunks/<id>.js.map').
 * Server maps are never served to the public, so they are not a leak risk and
 * must be left alone.
 *
 * This script only reads (readdirSync/statSync). It never deletes anything.
 *
 * Exit codes: 0 = clean, 1 = maps found (build must fail).
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TARGETS = ['.next/static'];
const MAX_REPORTED = 20;

/** Recursively collect *.map under dir. Returns [] if dir is absent. */
function findMaps(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;

  const walk = (d) => {
    let entries;
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.map')) out.push(p);
    }
  };

  walk(dir);
  return out;
}

const found = TARGETS.flatMap((t) => findMaps(path.join(ROOT, t)));

if (found.length === 0) {
  console.log('[sourcemap-guard] OK - no .map files in the build output.');
  process.exit(0);
}

const totalBytes = found.reduce((n, f) => {
  try {
    return n + fs.statSync(f).size;
  } catch {
    return n;
  }
}, 0);

console.error('');
console.error('[sourcemap-guard] BUILD FAILED - source maps would be deployed.');
console.error(`  found ${found.length} .map file(s), ${(totalBytes / 1048576).toFixed(1)} MB total`);
for (const t of TARGETS) {
  const inTarget = found.filter((f) => f.startsWith(path.join(ROOT, t)));
  if (inTarget.length) console.error(`  ${t}: ${inTarget.length}`);
}
console.error('');
console.error('  first files:');
for (const f of found.slice(0, MAX_REPORTED)) {
  console.error(`    ${path.relative(ROOT, f)}`);
}
if (found.length > MAX_REPORTED) {
  console.error(`    ... and ${found.length - MAX_REPORTED} more`);
}
console.error('');
console.error('  Fix: confirm next.config.js still sets');
console.error('    productionBrowserSourceMaps: true');
console.error('    canUploadSourcemaps = Boolean(SENTRY_AUTH_TOKEN && SENTRY_ORG && SENTRY_PROJECT)');
console.error('    sourcemaps: { deleteSourcemapsAfterUpload: canUploadSourcemaps,');
console.error('                   filesToDeleteAfterUpload: [\'.next/static/**/*.map\'] }');
console.error('');
console.error('  If SENTRY_AUTH_TOKEN / SENTRY_ORG / SENTRY_PROJECT are missing this');
console.error('  failure is INTENDED: deletion is disabled without upload credentials,');
console.error('  the maps survive, and shipping them would leak source. Set the env');
console.error('  vars in the build environment (they must be present, not just in a');
console.error('  local .env) rather than weakening this check.');
console.error('');
process.exit(1);