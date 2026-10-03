#!/usr/bin/env node
/**
 * Build guard: FAIL if any source map survives into the deployed static output.
 *
 * Why this exists
 * ---------------
 * next.config.js sets `productionBrowserSourceMaps: true` so webpack emits maps
 * for Sentry to upload, and `sourcemaps.deleteSourcemapsAfterUpload: true` so
 * the Sentry plugin removes them afterwards. If either half silently stops
 * working, every `.map` file stays in `.next/static` and Vercel serves it —
 * exposing the original TypeScript/JSX of the whole application, including
 * internal route structure and comment-level detail.
 *
 * That failure is invisible in a normal build: it still succeeds, it just ships
 * source. So this check runs as the last step of the build and exits non-zero
 * when anything is left behind.
 *
 * Exit codes: 0 = clean, 1 = maps found (build must fail).
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TARGETS = ['.next/static', '.next/server'];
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
console.error('    sourcemaps: { deleteSourcemapsAfterUpload: true,');
console.error('                   filesToDeleteAfterUpload: [...] }');
console.error('  (@sentry/nextjs 10.70.0 defaults deleteSourcemapsAfterUpload to');
console.error('  FALSE despite the TSDoc claiming true - it must be explicit.)');
console.error('');
process.exit(1);