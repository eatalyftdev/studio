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
 *   - Next's stdout/stderr is forwarded verbatim except for ANSI colour codes,
 *     which are stripped so the text Vercel parses stays clean.
 *   - The exit code of `next build` is preserved exactly.
 *   - verify-no-sourcemaps.mjs runs ONLY if the build succeeded, preserving the
 *     previous `next build && node verify-no-sourcemaps.mjs` semantics.
 *   - The timing table is printed on both success and failure, because the
 *     failure case is the one we are trying to diagnose.
 *   - Nothing in the reporting path can change the build's verdict.
 */

import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';

/**
 * Phase markers. `phase` is the label; `re` matches the first line of that
 * phase in Next's output. Only the FIRST match of each phase is recorded.
 *
 * Lines are compared AFTER normalize() strips indentation + ANSI, so these stay
 * `^`-anchored. Markers are matched against `next build`'s own stdout only —
 * `install (deps)` is effectively unreachable here because Vercel prints
 * "Installing dependencies..." before it ever invokes this script. It is kept
 * so a locally-run `npm run build` still annotates that phase.
 *
 * Declaration order is documentation order, NOT emission order; the renderer
 * sorts chronologically.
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

/** Strip ANSI colour codes and leading indentation.
 *
 * Next indents every build progress line by four spaces, so an `^`-anchored
 * marker regex silently matched nothing on the first real build and the table
 * came out empty. Normalising here keeps the regexes anchored and readable.
 */
function normalize(line) {
  return line.replace(/\u001b\[[0-9;]*m/g, '').replace(/^[ \t]+/, '');
}

/**
 * Render the phase-timing table. Pure and exported so it can be unit-tested.
 *
 * This reporter crashed on its first live run — a `let prev` declared inside a
 * block and read outside it — and turned a 6-minute successful build into a red
 * deployment. Its only job is observation, so it must never be able to fail the
 * build it is watching; the caller additionally guards it.
 *
 * @param seen  phase label -> ms offset at which it was first observed
 * @param total total build seconds
 */
export function formatTimingTable(seen, total) {
  const lines = ['[build-timing] ===== PHASE TIMING ====='];
  // Sort chronologically. The PHASES declaration order is documentation order,
  // not the order Next emits them in — using it as-is yields negative deltas.
  const order = PHASES.map((p) => p.phase)
    .filter((p) => seen.has(p))
    .sort((a, b) => seen.get(a) - seen.get(b));

  if (order.length === 0) {
    lines.push('[build-timing] (no phase markers observed - output format changed?)');
    // Still report the wall-clock total: an unparseable transcript must not
    // hide the one number that is always meaningful.
    lines.push(`[build-timing] TOTAL next build = ${total.toFixed(1)}s  (limit 2700s)`);
    return lines.join('\n') + '\n';
  }

  const labelW = Math.max(...order.map((p) => p.length), 22);
  let prev = 0;
  for (const p of order) {
    const at = seen.get(p) / 1000;
    const delta = at - prev;
    lines.push(`[build-timing] ${p.padEnd(labelW)}  start=${at.toFixed(1).padStart(7)}s  delta=${delta.toFixed(1).padStart(7)}s`);
    prev = at;
  }
  const tail = total - prev;
  lines.push(`[build-timing] ${'(after last marker)'.padEnd(labelW)}  start=${prev.toFixed(1).padStart(7)}s  delta=${tail.toFixed(1).padStart(7)}s`);
  lines.push(`[build-timing] TOTAL next build = ${total.toFixed(1)}s  (limit 2700s)`);
  return lines.join('\n') + '\n';
}

/**
 * Scan raw build output for phase markers, returning label -> ms offset.
 *
 * Exported so tests can drive it with a real Vercel transcript. `observe()`
 * is the streaming wrapper around this; keeping one implementation means the
 * tested path is the path that runs.
 *
 * @param lines   raw output lines, exactly as the child process emitted them
 * @param elapsed function returning ms elapsed since build start
 */
export function detectPhases(lines, elapsed) {
  const found = new Map();
  for (const raw of lines) {
    const line = normalize(raw);
    for (const { phase, re } of PHASES) {
      if (found.has(phase)) continue;
      if (re.test(line)) found.set(phase, elapsed());
    }
  }
  return found;
}

/**
 * How to launch `next build`.
 *
 * Do NOT rely on `next` being on PATH. `npm run` augments PATH with
 * node_modules/.bin, but this script is invoked as a bare `node <file>` by
 * vercel.json's buildCommand, so nothing puts that directory on PATH. On a
 * plain shell that surfaced as `'next.cmd' is not recognized` and a false
 * build failure.
 *
 * We invoke Next's JS entrypoint through the current node binary instead. That
 * is PATH-independent, works identically on Linux and Windows, and avoids
 * `shell: true` (which is both a command-injection footgun and a source of
 * Node's DEP0190 warning).
 */
export function nextInvocation(root = process.cwd()) {
  const entry = resolve(root, 'node_modules/next/dist/bin/next');
  if (existsSync(entry)) {
    return { cmd: process.execPath, args: [entry, 'build'] };
  }
  // Fallback for an unusual install layout (pnpm store, global link).
  const bin = process.platform === 'win32' ? 'next.cmd' : 'next';
  return { cmd: bin, args: ['build'] };
}

/**
 * Resolve the local TypeScript binary. Same rationale as nextInvocation():
 * do not depend on ambient PATH.
 */
export function resolveTsBin(root = process.cwd()) {
  const entry = resolve(root, 'node_modules/typescript/bin/tsc');
  if (existsSync(entry)) return entry;
  // TypeScript ships no .cmd shim concern here: node can run bin/tsc directly.
  return 'tsc';
}

/**
 * Run a command, streaming its stdout through `note` (annotated) and its
 * stderr verbatim. Resolves the process exit code (null if killed by signal —
 * callers treat that as failure via `?? 1`).
 */
export function runInherited(cmd, args, onLine) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
    child.on('error', reject);
    for (const [stream, tagged] of [[child.stdout, true], [child.stderr, false]]) {
      const rl = createInterface({ input: stream, crlfDelay: Infinity });
      rl.on('line', (raw) => {
        if (tagged && onLine) {
          onLine(raw.replace(/\u001b\[[0-9;]*m/g, '').replace(/^[ \t]+/, ''));
        } else {
          process.stdout.write(`${raw}\n`);
        }
      });
    }
    child.on('close', resolve);
  });
}

/** Spawn `next build`, stream its output, print the table, then run the guard.
 *
 * Order of operations (each step blocks the next):
 *   1. `npx tsc --noEmit` — a LONE type-check in its own process. Next's
 *      in-band type-check is disabled (next.config `ignoreBuildErrors: true`)
 *      because running webpack + tsc in one 8 GB container SIGKILLs it.
 *      A tsc failure fails the build immediately, with tsc's own diagnostics.
 *   2. `next build` (timed + streamed).
 *   3. `verify-no-sourcemaps.mjs` — only if the build succeeded.
 *
 * Split out of module scope so the file can be IMPORTED by tests without
 * launching a build — an unguarded top-level `spawn` made this module
 * unimportable (ERR_REQUIRE_ASYNC_MODULE) and therefore untestable.
 *
 * @returns process exit code
 */
export async function main() {
  const startedAt = Date.now();
  const seen = new Map();

  const note = (label, detail) => {
    const at = Date.now() - startedAt;
    process.stdout.write(`[build-timing] +${(at / 1000).toFixed(1)}s  ${label}${detail ? ` :: ${detail}` : ''}\n`);
  };

  // Step 1: standalone type-check in its own process. Blocking by design —
  // `next build` must not start with known type errors, and this is the step
  // whose memory is provably bounded (~1 GB for this tree) unlike the in-band
  // pass it replaces.
  note('tsc:start', 'npx tsc --noEmit');
  const tscCode = await runInherited(
    process.execPath,
    [resolveTsBin(), '--noEmit'],
    (line) => note('tsc', line),
  );
  note('tsc:end', `exit=${tscCode}`);
  if (tscCode !== 0) {
    process.stdout.write('[build-timing] tsc FAILED - next build not started (matches CI gate in .github/workflows/check.yml)\n');
    return tscCode ?? 1;
  }

  const { cmd, args } = nextInvocation();
  const child = spawn(cmd, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });

  note('build:start', `pid=${child.pid}`);

  function drain(stream, isError) {
    const rl = createInterface({ input: stream, crlfDelay: Infinity });
    rl.on('line', (raw) => {
      // detectPhases normalises internally; `clean` is only for echoing.
      for (const phase of detectPhases([raw], () => Date.now() - startedAt).keys()) {
        if (!seen.has(phase)) {
          seen.set(phase, Date.now() - startedAt);
          note('phase-start', phase);
        }
      }
      const clean = normalize(raw);
      if (isError) process.stderr.write(`${clean}\n`);
      else process.stdout.write(`${clean}\n`);
    });
    return new Promise((resolve) => rl.on('close', resolve));
  }

  await Promise.all([drain(child.stdout, false), drain(child.stderr, true)]);

  const code = await new Promise((resolve) => child.on('close', resolve));
  const total = (Date.now() - startedAt) / 1000;

  // Reporting must never change the build's verdict. A throw here previously
  // discarded a fully successful build; swallow and say so instead.
  try {
    process.stdout.write(formatTimingTable(seen, total));
    process.stdout.write('[build-timing] ============================\n');
    process.stdout.write(`[build-timing] next build exit code = ${code}\n`);
  } catch (err) {
    process.stdout.write(`[build-timing] timing report failed (non-fatal): ${err?.message}\n`);
  }

  if (code !== 0) {
    process.stdout.write('[build-timing] build FAILED - sourcemap guard not run (matches `next build && node verify-no-sourcemaps.mjs`)\n');
    return code ?? 1;
  }

  // Preserve the existing post-build sourcemap guard exactly.
  note('guard:start', 'verify-no-sourcemaps.mjs');
  const guard = spawn(process.execPath, ['verify-no-sourcemaps.mjs'], { stdio: 'inherit' });
  const guardCode = await new Promise((resolve) => guard.on('close', resolve));
  note('guard:end', `exit=${guardCode}`);

  return guardCode ?? 1;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === new URL(`file://${process.argv[1].replace(/\\/g, '/')}`).href;

if (invokedDirectly) {
  // No top-level await: this file is also imported by tsx --test, which
  // transpiles to CJS where top-level await is a hard transform error.
  main().then(
    (code) => process.exit(code),
    (err) => {
      process.stderr.write(`[build-timing] fatal: ${err?.stack ?? err}\n`);
      process.exit(1);
    },
  );
}