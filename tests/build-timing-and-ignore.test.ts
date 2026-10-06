import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, isAbsolute } from 'node:path';

import { formatTimingTable, detectPhases, nextInvocation, resolveTsBin, runInherited } from '../build-with-timing.mjs';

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

// --- next binary resolution --------------------------------------------------
// Regression cover: the script originally spawned bare `next`, which only works
// when node_modules/.bin happens to be on PATH. Under `node build-with-timing.mjs`
// (what vercel.json runs) it is not, producing a false build failure.

test('next is launched via an absolute entrypoint, not bare PATH lookup', () => {
  const { cmd, args } = nextInvocation(root);
  assert.equal(cmd, process.execPath, 'must run through the current node binary');
  assert.ok(args[0] && isAbsolute(args[0]), `expected absolute path, got ${args[0]}`);
  assert.ok(args[0].endsWith(resolve('node_modules', 'next', 'dist', 'bin', 'next')));
  assert.equal(args[1], 'build');
  assert.ok(existsSync(args[0]), 'resolved next entrypoint must actually exist');
});

test('nextInvocation never relies on shell:true', () => {
  // shell:true is a command-injection footgun and is unnecessary now that we
  // pass an absolute path; it also produced Node DEP0190 warnings.
  // Strip comments first — the phrase legitimately appears in the rationale.
  const code = readFileSync(resolve(root, 'build-with-timing.mjs'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /shell\s*:\s*true/);
  assert.doesNotMatch(code, /shell\s*:\s*process\.platform/);
});

// --- standalone tsc step ------------------------------------------------------
// The blocking `npx tsc --noEmit` before `next build` must stay wired — it is
// what lets next.config disable the in-band type-check without losing the gate.
test('build runs standalone tsc first and blocks next build on failure', () => {
  const timing = readFileSync(resolve(root, 'build-with-timing.mjs'), 'utf8');
  assert.match(timing, /resolveTsBin\(\)/);
  assert.match(timing, /tsc FAILED - next build not started/);
  // Failure returns before nextInvocation() is ever reached. Strip comments
  // first — `nextInvocation()` legitimately appears in a doc comment ABOVE the
  // tsc call, which made a naive indexOf invert the ordering assertion.
  const code = timing
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const tscIdx = code.indexOf('resolveTsBin()');
  const nextIdx = code.indexOf('nextInvocation()');
  assert.ok(tscIdx > 0 && nextIdx > tscIdx, 'tsc step must precede the next build step');
  assert.ok(existsSync(resolveTsBin(root)), 'resolved tsc binary must exist in this checkout');
});

// --- main-only deploys --------------------------------------------------------
// The custom ignore script was deleted. vercel.json now carries a one-liner
// that Vercel evaluates itself: non-main refs exit 0 (skip), main exits 1.

test('vercel.json ignores every non-main branch inline', () => {
  const cfg = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'));
  assert.match(cfg.ignoreCommand, /VERCEL_GIT_COMMIT_REF/);
  assert.match(cfg.ignoreCommand, /!=\s*['"]?main['"]?/);
  assert.doesNotMatch(cfg.ignoreCommand, /vercel-ignore-command/);
});

test('the custom ignore script is gone and stays gone', () => {
  assert.ok(!existsSync(resolve(root, 'vercel-ignore-command.mjs')), 'vercel-ignore-command.mjs must be deleted');
  const ignore = readFileSync(resolve(root, '.vercelignore'), 'utf8');
  assert.ok(!ignore.includes('vercel-ignore-command'), '.vercelignore must not reference the deleted script');
  assert.ok(ignore.includes('!build-with-timing.mjs'), 'the timing wrapper must still be shipped');
  assert.ok(existsSync(resolve(root, 'build-with-timing.mjs')));
  assert.ok(existsSync(resolve(root, 'verify-no-sourcemaps.mjs')));
});

// --- packaging invariants ---------------------------------------------------
// The build entrypoint is referenced by vercel.json. If .vercelignore ever stops
// shipping it the deploy breaks, and that failure is only visible on Vercel.
// Assert the wiring here instead.
test('vercel.json wires the build script and the main-only ignore', () => {
  const cfg = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'));
  assert.match(cfg.buildCommand, /node build-with-timing\.mjs/);
  // Ignore logic is a Vercel-evaluated one-liner now — no script to wire.
  assert.match(cfg.ignoreCommand, /VERCEL_GIT_COMMIT_REF/);
});

test('the source-map guard is still wired and still runs after the build', () => {
  const cfg = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'));
  assert.ok(cfg.buildCommand.includes('build-with-timing.mjs'));
  const timing = readFileSync(resolve(root, 'build-with-timing.mjs'), 'utf8');
  assert.match(timing, /verify-no-sourcemaps\.mjs/);
  // Guard must only run on a successful build (`next build && guard` semantics).
  assert.match(timing, /if \(code !== 0\)[\s\S]*process\.exit\(code/);
  // Next's own in-band type-check is OFF (it OOMs the 8 GB builder), but the
  // gate is not gone: build-with-timing.mjs runs a lone `tsc --noEmit` first,
  // and .github/workflows/check.yml blocks merges on the same command.
  const nextConfig = readFileSync(resolve(root, 'next.config.js'), 'utf8');
  assert.match(nextConfig, /ignoreBuildErrors: true/);
  assert.match(nextConfig, /ignoreDuringBuilds: true/);
  assert.match(timing, /tsc FAILED - next build not started/);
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
  for (const f of ['build-with-timing.mjs', 'verify-no-sourcemaps.mjs']) {
    assert.ok(ignore.includes(`!${f}`), `${f} should be explicitly re-included`);
    assert.ok(existsSync(resolve(root, f)), `${f} must exist at the repo root`);
  }
});