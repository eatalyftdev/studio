import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = process.cwd();

/**
 * Regression tests for the production build failure at eb744d18:
 *   "[sourcemap-guard] OK - no .map files in the build output." followed by
 *   ENOENT: no such file or directory, lstat '.next/server/chunks/18509.js.map'
 *
 * next.config.js used to pass a filesToDeleteAfterUpload list containing BOTH a
 * .next/static glob and a .next/server glob. Sentry deletes those after
 * uploading (handleRunAfterProductionCompile.js line 51), but Next had already
 * written .nft.json trace files listing the server chunk maps, so Vercel's
 * output packaging lstat'd files that no longer existed. All 398 pages
 * compiled, then packaging failed.
 *
 * These tests load the real config and assert on the values actually handed to
 * withSentryConfig. Text-matching next.config.js is not viable: the file
 * documents this exact failure in comments, and its glob strings contain
 * comment-like sequences that make naive comment stripping corrupt real code.
 */

interface SentrySourcemapOptions {
  deleteSourcemapsAfterUpload?: boolean;
  filesToDeleteAfterUpload?: string | string[];
}

interface SentryOptions {
  authToken?: string;
  org?: string;
  project?: string;
  sourcemaps?: SentrySourcemapOptions;
}

const CRED_KEYS = ['SENTRY_AUTH_TOKEN', 'SENTRY_ORG', 'SENTRY_PROJECT'] as const;

/**
 * Load next.config.js with @sentry/nextjs stubbed, so we observe exactly what
 * the config passes to withSentryConfig without running Sentry or webpack.
 * The test runner gives each file its own process, so patching Module._load
 * here cannot leak into other test files.
 */
function loadSentryOptions(env: Record<string, string>) {
  const require_ = createRequire(path.join(ROOT, 'package.json'));
  const Module = require_('node:module') as {
    _load: (request: string, ...rest: unknown[]) => unknown;
  };
  const originalLoad = Module._load;
  const savedEnv = { ...process.env };

  Module._load = function patched(request: string, ...rest: unknown[]) {
    if (request === '@sentry/nextjs') {
      return {
        withSentryConfig: (cfg: unknown, opts: SentryOptions) => ({ __cfg: cfg, __opts: opts }),
      };
    }
    return originalLoad.call(this, request, ...rest);
  };

  try {
    for (const k of CRED_KEYS) delete process.env[k];
    Object.assign(process.env, env);
    for (const k of Object.keys(require_.cache)) delete require_.cache[k];
    const loaded = require_(path.join(ROOT, 'next.config.js')) as {
      __cfg: Record<string, unknown>;
      __opts: SentryOptions;
    };
    return { cfg: loaded.__cfg, opts: loaded.__opts };
  } finally {
    Module._load = originalLoad;
    for (const k of Object.keys(process.env)) {
      if (!(k in savedEnv)) delete process.env[k];
    }
    Object.assign(process.env, savedEnv);
    for (const k of Object.keys(require_.cache)) delete require_.cache[k];
  }
}

const WITH_CREDS = {
  SENTRY_AUTH_TOKEN: 'sntrys_test_token',
  SENTRY_ORG: 'eatalyft',
  SENTRY_PROJECT: 'web',
};

const allPermutations: Array<[string, Record<string, string>]> = [
  ['all credentials present', WITH_CREDS],
  ['SENTRY_AUTH_TOKEN missing', { SENTRY_ORG: 'eatalyft', SENTRY_PROJECT: 'web' }],
  ['SENTRY_ORG missing', { SENTRY_AUTH_TOKEN: 'sntrys_test_token', SENTRY_PROJECT: 'web' }],
  ['SENTRY_PROJECT missing', { SENTRY_AUTH_TOKEN: 'sntrys_test_token', SENTRY_ORG: 'eatalyft' }],
  ['all credentials missing', {}],
];

test('Sentry never deletes .next/server source maps, under any credential state', () => {
  for (const [label, env] of allPermutations) {
    const { opts } = loadSentryOptions(env);
    const raw = opts.sourcemaps?.filesToDeleteAfterUpload;
    const globs = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
    for (const glob of globs) {
      assert.ok(
        glob.startsWith('.next/static/'),
        `${label}: deletion glob must stay under .next/static, got "${glob}"`,
      );
    }
  }
});

test('with credentials, exactly the .next/static maps are deleted', () => {
  const { opts } = loadSentryOptions(WITH_CREDS);
  assert.equal(opts.sourcemaps?.deleteSourcemapsAfterUpload, true);
  assert.deepEqual(opts.sourcemaps?.filesToDeleteAfterUpload, ['.next/static/**/*.map']);
});

test('without upload credentials, deletion is switched off entirely', () => {
  // Sentry only logs "No auth token provided" (canUploadSourceMaps,
  // build-plugin-manager.js line 561) but still calls deleteArtifacts(), which
  // would destroy the maps without ever uploading them while the guard passed -
  // a silent permanent loss of symbolication. With deletion off, the maps
  // survive in .next/static, verify-no-sourcemaps.mjs finds them, and the build
  // fails loudly instead.
  for (const [label, env] of allPermutations.filter(([, e]) => !Object.keys(e).length || CRED_KEYS.some((k) => !e[k]))) {
    const { opts } = loadSentryOptions(env);
    assert.equal(
      opts.sourcemaps?.deleteSourcemapsAfterUpload,
      false,
      `${label}: deleteSourcemapsAfterUpload must be false when credentials are missing`,
    );
    assert.equal(
      opts.sourcemaps?.filesToDeleteAfterUpload,
      undefined,
      `${label}: filesToDeleteAfterUpload must be absent when credentials are missing`,
    );
  }
});

test('productionBrowserSourceMaps is disabled for local builds to prevent OOM', () => {
  // Source maps are disabled locally to prevent OOM during build on memory-constrained
  // environments (8 GB RAM). On Vercel (8 GB builder), source maps are enabled via
  // vercel.json build command. See next.config.js comments for details.
  const { cfg } = loadSentryOptions(WITH_CREDS);
  assert.equal(cfg.productionBrowserSourceMaps, false);
});

test('the guard scans .next/static only, never .next/server', () => {
  const guard = fs.readFileSync(path.join(ROOT, 'verify-no-sourcemaps.mjs'), 'utf8');
  const targets = guard.match(/const TARGETS = \[([^\]]*)\]/);
  assert.ok(targets, 'guard should declare a TARGETS list');

  const list = targets[1]
    .split(',')
    .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);

  assert.deepEqual(
    list,
    ['.next/static'],
    `guard TARGETS must be exactly ['.next/static'], got ${JSON.stringify(list)}`,
  );
});

test('the guard never deletes anything', () => {
  // It is a read-only check. If it ever started unlinking files it could
  // reintroduce the same ENOENT during packaging.
  const guard = fs.readFileSync(path.join(ROOT, 'verify-no-sourcemaps.mjs'), 'utf8');
  const code = guard.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !l.trim().startsWith('*') && !l.trim().startsWith('//')).join('\n');
  for (const fn of ['unlink', 'unlinkSync', 'rm', 'rmSync', 'truncate', 'rename', 'renameSync', 'writeFile', 'writeFileSync']) {
    assert.doesNotMatch(code, new RegExp(`fs\\.(promises\\.)?${fn}\\s*\\(`), `guard must not call fs.${fn}`);
  }
});

test('vercel.json runs the guard as the last build step', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')) as {
    buildCommand: string;
  };
  // The guard is still the last thing the build does, but it is now invoked by
  // build-with-timing.mjs rather than by an inline `&&`. The wrapper must run
  // it only on build success and must propagate its exit code, otherwise a
  // failing guard would be silently swallowed.
  assert.match(vercel.buildCommand, /node build-with-timing\.mjs\s*$/);
  const wrapper = fs.readFileSync(path.join(ROOT, 'build-with-timing.mjs'), 'utf8');
  assert.match(wrapper, /verify-no-sourcemaps\.mjs/);
  assert.match(wrapper, /if \(code !== 0\)[\s\S]*?return code/);
  // Assert the intent, not one exact call shape: the guard's exit code must be
  // what the process exits with, so a failing guard can never be swallowed.
  assert.match(wrapper, /return guardCode/, 'guard exit code must be returned');
  assert.match(wrapper, /process\.exit\(code\)/, 'that code must become the process exit code');
});

test('the heap cap and NODE_ENV are preserved in the build command', () => {
  // The wrapper changed how the build is invoked, not what it is allowed to
  // consume. Both flags were chosen to avoid OOM/SIGKILL on the 2 vCPU / 8 GB
  // builder and must not be dropped in passing.
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')) as {
    buildCommand: string;
  };
  // Heap is 4096 (half the 8 GB Vercel builder). 6144 SIGKILL-ed, and 5120
  // still OOM'd once Next's own type-check ran in-band beside the webpack
  // heap — the type-check now runs as a separate sequential step, so 4096
  // is enough for webpack + the Sentry plugin + sourcemap generation.
  assert.match(vercel.buildCommand, /NODE_OPTIONS=--max-old-space-size=4096/);
  assert.match(vercel.buildCommand, /NODE_ENV=production/);
});