import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { isNonWebFile, decide } from '../vercel-ignore-command.mjs';
import { formatTimingTable, detectPhases } from '../build-with-timing.mjs';

const root = resolve(import.meta.dirname, '..');

// --- timing reporter ---------------------------------------------------------
// Regression cover for the first live run: `let prev` was scoped inside a block
// and read outside it, so the reporter threw ReferenceError AFTER a successful
// `next build` and Vercel marked the whole deployment failed.

// Verbatim progress lines from Vercel build dpl of commit af625de. Next indents
// each by four spaces — that indentation is what defeated the `^`-anchored regexes.
const REAL_BUILD_LINES = [
  '    ▲ Next.js 15.5.23',
  '    Creating an optimized production build ...',
  '  ✓ Compiled successfully in 3.5min',
  '    Linting and checking validity of types ...',
  '    Collecting page data ...',
  '    Generating static pages (0/398) ...',
  '  ✓ Generating static pages (398/398)',
  '    Finalizing page optimization ...',
  '    Collecting build traces ...',
];

test('timing table renders without throwing for a real build transcript', () => {
  // Drive detection off the VERBATIM Vercel log. This is the assertion that
  // would have caught the original bug: the 4-space indent made every
  // `^`-anchored regex miss, so the table rendered empty.
  let clock = 0;
  const seen = detectPhases(REAL_BUILD_LINES, () => {
    clock += 1000;
    return clock;
  });

  const out = formatTimingTable(seen, clock / 1000);

  // Each phase really present in the log must be detected.
  for (const phase of [
    'compile (webpack)',
    'lint + type-check',
    'collect page data',
    'generating static pages',
    'collecting build traces',
    'finalizing',
  ]) {
    assert.ok(seen.has(phase), `phase not detected from real log: ${phase}`);
  }

  assert.doesNotMatch(out, /no phase markers observed/);
  assert.match(out, /TOTAL next build/);
});

test('timing table tolerates the empty-marker case (must not throw)', () => {
  // This is the case that reached `prev` before it was declared.
  const out = formatTimingTable(new Map(), 12.5);
  assert.match(out, /no phase markers observed/);
  // Still reports the total — an unparseable log must not hide how long we took.
  assert.match(out, /12\.5s/);
});

test('timing table reports phases in chronological order with non-negative deltas', () => {
  // Declaration order in PHASES is documentation order, NOT emission order.
  // Reading it as-is produced negative deltas.
  const seen = new Map();
  seen.set('lint + type-check', 190_000);
  seen.set('compile (webpack)', 3_000);

  const out = formatTimingTable(seen, 200);
  const compileIdx = out.indexOf('compile (webpack)');
  const lintIdx = out.indexOf('lint + type-check');
  assert.ok(compileIdx < lintIdx, 'compile must be reported before lint');

  for (const m of out.matchAll(/delta=\s*(-?[\d.]+)s/g)) {
    assert.ok(Number(m[1]) >= 0, `delta must never be negative, got ${m[1]}`);
  }
});

test('normalize strips ANSI codes and indentation from real Next output', () => {
  // Behavioural, not textual: asserting on source text broke the moment the
  // streaming loop was refactored. Assert what normalize actually does.
  assert.equal(
    detectPhases(['    Collecting page data ...'], () => 0).has('collect page data'),
    true,
    'leading indentation must not defeat the marker',
  );
  assert.equal(
    detectPhases(['\u001b[32m    Collecting page data ...\u001b[39m'], () => 0).has('collect page data'),
    true,
    'ANSI colour codes must not defeat the marker',
  );
});

test('the reporter is guarded so it can never fail a successful build', () => {
  const src = readFileSync(resolve(root, 'build-with-timing.mjs'), 'utf8');
  assert.match(src, /timing report failed \(non-fatal\)/);
  // Importing the module must not launch a build (that made it untestable).
  assert.match(src, /if \(invokedDirectly\)/);
});

// --- exit-code contract -----------------------------------------------------
// 0 = skip the build, 1 = run it. Every unknown/ambiguous input must be 1.
test('exit-code semantics are documented in the source', () => {
  const src = readFileSync(resolve(root, 'vercel-ignore-command.mjs'), 'utf8');
  assert.match(src, /exit 0 -> deployment is SKIPPED/);
  assert.match(src, /exit 1 -> Vercel CONTINUES with the build/);
});

// --- non-web classification -------------------------------------------------
test('non-web directories are skippable', () => {
  for (const p of [
    'mobile/customer/app.json',
    'apps/eatalyft-realtor/tsconfig.json',
    'packages/api-client/src/index.ts',
    'eatalyft-jarvis/main.py',
    'docs/ARCHITECTURE.md',
    'tests/scroll-lock.test.ts',
    'scripts/check-links.mjs',
    '.github/workflows/mobile.yml',
    '.agents/notes.md',
    'supabase/migrations/20261010_user_sessions.sql',
    'README.md',
  ]) {
    assert.equal(isNonWebFile(p), true, `${p} should be non-web`);
  }
});

test('web build inputs always build', () => {
  for (const p of [
    'vercel.json',
    '.vercelignore',
    'next.config.js',
    'tsconfig.json',
    'package.json',
    'package-lock.json',
    'middleware.ts',
    'proxy.ts',
    'tailwind.config.ts',
    'build-with-timing.mjs',
    'verify-no-sourcemaps.mjs',
    'src/app/page.tsx',
    'src/lib/fx/store.ts',
    'public/logo.png',
  ]) {
    assert.equal(isNonWebFile(p), false, `${p} must build`);
  }
});

test('dotfiles and env files are never silently skipped', () => {
  assert.equal(isNonWebFile('.eslintrc.json'), true);
  // An env change can flip behaviour at build time, so it must build.
  assert.equal(isNonWebFile('.env.production'), false);
  assert.equal(isNonWebFile('.vercel/project.json'), true);
});

// --- skip only when ALL changed paths are non-web ---------------------------
test('skips when every changed path is non-web', () => {
  const v = decide(['mobile/driver/app.json', 'docs/X.md']);
  assert.equal(v.skip, true);
  assert.equal(v.webTouching.length, 0);
});

test('builds when any single path is web', () => {
  for (const changed of [
    ['mobile/driver/app.json', 'src/app/page.tsx'],
    ['docs/X.md', 'next.config.js'],
    ['tests/a.test.ts', 'package.json'],
  ]) {
    const v = decide(changed);
    assert.equal(v.skip, false, `${changed.join(',')} should build`);
    assert.equal(v.webTouching.length, 1);
  }
});

test('an empty diff builds rather than skipping', () => {
  const v = decide([]);
  assert.equal(v.skip, false);
  assert.match(v.reason, /empty diff/);
});

// --- packaging invariants ---------------------------------------------------
// Both new build entrypoints are referenced by vercel.json. If .vercelignore ever
// stops shipping them the deploy breaks, and that failure is only visible on
// Vercel. Assert the wiring here instead.
test('vercel.json wires both root scripts', () => {
  const cfg = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'));
  assert.match(cfg.buildCommand, /node build-with-timing\.mjs/);
  assert.match(cfg.ignoreCommand, /node vercel-ignore-command\.mjs/);
});

test('the source-map guard is still wired and still runs after the build', () => {
  const cfg = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'));
  assert.ok(cfg.buildCommand.includes('build-with-timing.mjs'));
  const timing = readFileSync(resolve(root, 'build-with-timing.mjs'), 'utf8');
  assert.match(timing, /verify-no-sourcemaps\.mjs/);
  // Guard must only run on a successful build (`next build && guard` semantics).
  assert.match(timing, /if \(code !== 0\)[\s\S]*process\.exit\(code/);
  // Type checking must stay on in the Vercel build.
  const nextConfig = readFileSync(resolve(root, 'next.config.js'), 'utf8');
  assert.match(nextConfig, /ignoreBuildErrors: false/);
});

test('.next/server sourcemaps are never deleted', () => {
  const nextConfig = readFileSync(resolve(root, 'next.config.js'), 'utf8');
  const deletions = [...nextConfig.matchAll(/filesToDeleteAfterUpload:\s*\[([^\]]*)\]/g)].map((m) => m[1]);
  assert.ok(deletions.length > 0, 'expected a filesToDeleteAfterUpload glob');
  for (const d of deletions) {
    assert.ok(d.includes('.next/static'), `unexpected deletion target: ${d}`);
    assert.ok(!d.includes('.next/server'), `.next/server maps must never be deleted: ${d}`);
  }
});

test('build entrypoints are not swallowed by .vercelignore', () => {
  const ignore = readFileSync(resolve(root, '.vercelignore'), 'utf8');
  for (const f of ['build-with-timing.mjs', 'vercel-ignore-command.mjs', 'verify-no-sourcemaps.mjs']) {
    assert.ok(ignore.includes(`!${f}`), `${f} should be explicitly re-included`);
    assert.ok(existsSync(resolve(root, f)), `${f} must exist at the repo root`);
  }
});