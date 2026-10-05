#!/usr/bin/env node
/**
 * Vercel `ignoreCommand`: decides whether a push needs a web build at all.
 *
 * Exit-code semantics (this is the whole contract; Vercel documents nothing else):
 *   exit 0 -> deployment is SKIPPED. No build, no install, no build minutes spent.
 *   exit 1 -> Vercel CONTINUES with the build.
 *
 * Every failure mode below exits 1. The design bias is deliberate: skipping a
 * build that should have run ships a stale web bundle, which is a much worse
 * outcome than wasting a build on a commit that did not need one. A bug in this
 * script can cost build minutes; a wrong "skip" can cost correctness.
 *
 * MUST live at the repository root - `scripts/` is in .vercelignore, so this file
 * would not exist on the Vercel builder and every deploy would fail.
 */

import { execFileSync } from 'node:child_process';
import process from 'node:process';

const BUILD = 1;
const SKIP = 0;

/** Paths whose changes can never affect the Next.js web bundle. */
const NON_WEB_PREFIXES = [
  'mobile/',
  'apps/',
  'packages/',
  'eatalyft-jarvis/',
  'mesomb-microservice/',
  'docs/',
  'tests/',
  'scripts/',
  '.agents/',
  '.github/',
  '.idea/',
  '.vscode/',
  'supabase/',
];

/**
 * Root-level files that are build inputs. These are listed explicitly so that
 * editing one of them always builds, even though they are short names. Anything
 * not matched by NON_WEB_PREFIXES or this list falls through to "build".
 */
const WEB_INPUT_FILES = new Set([
  'vercel.json',
  '.vercelignore',
  'next.config.js',
  'next.config.mjs',
  'next.config.ts',
  'tsconfig.json',
  'tsconfig.scripts.json',
  'package.json',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'postcss.config.js',
  'postcss.config.mjs',
  'tailwind.config.js',
  'tailwind.config.ts',
  'middleware.ts',
  'proxy.ts',
  'proxy.tsx',
  'build-with-timing.mjs',
  'verify-no-sourcemaps.mjs',
]);

/** True when a changed path cannot affect the web bundle. Default is false. */
export function isNonWebFile(f) {
  if (NON_WEB_PREFIXES.some((p) => f.startsWith(p))) return true;
  if (WEB_INPUT_FILES.has(f)) return false;
  // Dotfiles at the repo root (other than explicit build inputs) are tooling
  // config. Never classify .env* this way: env changes must always build.
  if (f.startsWith('.') && !f.startsWith('.env')) return true;
  if (/^[^/]+\.md$/i.test(f)) return true;
  return false;
}

/**
 * Decide from a list of changed paths.
 * Returns { skip: boolean, reason: string, webTouching: string[] }.
 * Skip is only ever true when every path is non-web AND the list is non-empty.
 */
export function decide(changed) {
  const webTouching = changed.filter((f) => !isNonWebFile(f));
  if (changed.length === 0) {
    return { skip: false, reason: 'empty diff (force-push, shallow clone, or unknown)', webTouching };
  }
  if (webTouching.length === 0) {
    return { skip: true, reason: `all ${changed.length} changed file(s) are non-web paths`, webTouching };
  }
  return { skip: false, reason: `touches web: ${webTouching.slice(0, 5).join(', ')}`, webTouching };
}

function log(msg) {
  process.stdout.write(`[vercel-ignore] ${msg}\n`);
}

export function main(env = process.env) {
  const prev = env.VERCEL_GIT_PREVIOUS_SHA;
  const cur = env.VERCEL_GIT_COMMIT_SHA;

  if (!prev) return { code: 1, why: 'VERCEL_GIT_PREVIOUS_SHA is unset/unknown - building to be safe' };
  if (!cur) return { code: 1, why: 'VERCEL_GIT_COMMIT_SHA is unset/unknown - building to be safe' };

  let changed;
  try {
    // Vercel clones with --depth 1, so the previous deployment's commit is NOT
    // in the object database and `git diff prev..cur` fails with
    //   "could not diff <sha>..<sha> - building to be safe".
    // That fail-safe is correct but makes this command a permanent no-op: every
    // deploy builds regardless of what changed. Fetch the one commit we need
    // before diffing. `cat-file -e` avoids a fetch entirely on the first
    // deployment, where VERCEL_GIT_PREVIOUS_SHA is typically all zeros.
    const hasCommit = (sha) => {
      try {
        execFileSync('git', ['cat-file', '-e', `${sha}^{commit}`], { stdio: 'ignore' });
        return true;
      } catch {
        return false;
      }
    };

    if (!hasCommit(prev)) {
      execFileSync('git', ['fetch', '--no-tags', '--depth=1', 'origin', prev], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    }

    changed = execFileSync('git', ['diff', '--name-only', `${prev}..${cur}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 32 * 1024 * 1024,
    })
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  } catch (err) {
    const step = /fetch/.test(String(err.message)) ? 'fetch failed' : 'diff failed';
    return { code: 1, why: `${step} for ${prev}..${cur} - building to be safe`, changed: [] };
  }

  const verdict = decide(changed);
  log(
    `diff ${prev.slice(0, 8)}..${cur.slice(0, 8)}: ${changed.length} file(s), ${verdict.webTouching.length} web-relevant`,
  );
  if (changed.length <= 12) {
    for (const f of changed) log(`  ${isNonWebFile(f) ? 'skip ' : 'BUILD '}${f}`);
  }
  return { code: verdict.skip ? 0 : 1, why: verdict.reason, changed };
}

const invokedDirectly =
  process.argv[1] && import.meta.url === new URL(`file://${process.argv[1].replace(/\\/g, '/')}`).href;

if (invokedDirectly) {
  const { code, why } = main();
  log(`${code === 0 ? 'SKIP build' : 'BUILD'} - ${why}`);
  process.exit(code);
}