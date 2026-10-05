import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { isNonWebFile, decide } from '../vercel-ignore-command.mjs';

const root = resolve(import.meta.dirname, '..');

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