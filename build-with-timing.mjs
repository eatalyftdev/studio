#!/usr/bin/env node
/**
 * Runs `next build`, streams its output unchanged, and prints a per-phase
 * timing table so future Vercel logs show WHERE the time goes.
 *
 * Why this exists
 * ---------------
 * The production redeploy of 91514cb (dpl_F7DuR5fSvpzMn1Y6Gk7srQ9cNKsQ) hit the
 * 45-minute limit with "Compiled successfully in 7.8min" followed by
 * "Linting and checking validity of types ..." as its last line, while the READY
 * build of the SAME commit type-checked in ~80s. Those two facts are not
 * reconcilable by any amount of tsconfig narrowing: if the whole type-check
 * takes 80s when it works, removing files from it cannot recover ~35 minutes.
 *
 * Next.js does not expose build-phase hooks, so rather than patching or forking
 * it we timestamp its own progress markers as they stream past. That yields a
 * table of real measurements instead of estimates.
 *
 * This MUST live at the repository root: `scripts/` is listed in .vercelignore,
 * so anything under it does not exist on the Vercel builder. This is the same
 * class of bug that made verify-no-sourcemaps.mjs have to live at the root.
 *
 * Contract:
 *   - Next's stdout/stderr is piped through verbatim (Vercel parses it).
 *   - The exit code of `next build` is preserved exactly.
 *   - verify-no-sourcemaps.mjs runs ONLY if the build succeeded, preserving the
 *     previous `next build && node verify-no-sourcemaps.mjs` semantics.
 *   - The timing table is printed on both success and failure, because the
 *     failure case is the one we are trying to diagnose.
 */

import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import process from 'node:process';

/**
 * Ordered markers. `phase` is the label; `re` matches the first line of that
 * phase in Next's output. Only the FIRST match of each phase is recorded.
 */
const PHASES = [
  { phase: 'install (deps)', re: /^(?:Installing dependencies|Running "npm install"|Packages:)/ },
  { phase: 'collect page data', re: /^Collecting page data/ },
  { phase: 'generating static pages', re: /^Generating static pages/ },
  { phase: 'collecting build traces', re: /^Collecting build traces/ },
  { phase: 'lint + type-check', re: /^Linting and checking validity of types/ },
  { phase: 'compile (webpack)', re: /^(?:Creating an optimized production build|Compiled successfully)/ },
  { phase: 'sentry upload', re: /Sentry.*(?:upload|Upload)/ },
  { phase: 'finalizing', re: /^Finalizing page optimization/ },
];

const started = Date.now();
const seen = new Map();
const marks = [];

function note(label, detail) {
  const at = Date.now() - started;
  marks.push({ label, detail, at });
  process.stdout.write(`[build-timing] +${(at / 1000).toFixed(1)}s  ${label}${detail ? ` :: ${detail}` : ''}\n`);
}

const next = process.platform === 'win32' ? 'next.cmd' : 'next';

const child = spawn(next, ['build'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: process.env,
  shell: process.platform === 'win32',
});

note('build:start', `pid=${child.pid}`);

function observe(line) {
  for (const { phase, re } of PHASES) {
    if (seen.has(phase)) continue;
    if (re.test(line)) {
      seen.set(phase, Date.now() - started);
      note(`phase-start`, phase);
    }
  }
}

function drain(stream, isError) {
  const rl = createInterface({ input: stream, crlfDelay: Infinity });
  rl.on('line', (line) => {
    observe(line);
    const clean = line.replace(/\u001b\[[0-9;]*m/g, '');
    if (isError) process.stderr.write(`${clean}\n`);
    else process.stdout.write(`${clean}\n`);
  });
  return new Promise((resolve) => rl.on('close', resolve));
}

await Promise.all([drain(child.stdout, false), drain(child.stderr, true)]);

const code = await new Promise((resolve) => child.on('close', resolve));
const total = (Date.now() - started) / 1000;

process.stdout.write('\n[build-timing] ===== PHASE TIMING =====\n');

const order = PHASES.map((p) => p.phase).filter((p) => seen.has(p));
if (order.length === 0) {
  process.stdout.write('[build-timing] (no phase markers observed - output format changed?)\n');
} else {
  const widths = order.map((p) => p.length);
  const labelW = Math.max(...widths, 22);
  let prev = 0;
  for (const p of order) {
    const at = seen.get(p) / 1000;
    const delta = at - prev;
    process.stdout.write(`[build-timing] ${p.padEnd(labelW)}  start=${at.toFixed(1).padStart(7)}s  delta=${delta.toFixed(1).padStart(7)}s\n`);
    prev = at;
  }
}

const tail = total - prev;
if (order.length > 0) {
  process.stdout.write(`[build-timing] ${'(after last marker)'.padEnd(22)}  start=${prev.toFixed(1).padStart(7)}s  delta=${tail.toFixed(1).padStart(7)}s\n`);
}
process.stdout.write(`[build-timing] TOTAL next build = ${total.toFixed(1)}s  (limit 2700s)\n`);
process.stdout.write('[build-timing] ============================\n');
process.stdout.write(`[build-timing] next build exit code = ${code}\n`);

if (code !== 0) {
  process.stdout.write('[build-timing] build FAILED - sourcemap guard not run (matches `next build && node verify-no-sourcemaps.mjs`)\n');
  process.exit(code ?? 1);
}

// Preserve the existing post-build sourcemap guard exactly.
note('guard:start', 'verify-no-sourcemaps.mjs');
const guard = spawn(process.execPath, ['verify-no-sourcemaps.mjs'], { stdio: 'inherit' });
const guardCode = await new Promise((resolve) => guard.on('close', resolve));
note('guard:end', `exit=${guardCode}`);

process.exit(guardCode ?? 1);