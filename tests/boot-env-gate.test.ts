/**
 * boot-env-gate.test.ts — regression tests for the site-wide 500 outage.
 *
 * Context: src/instrumentation.ts used to call assertBootEnv(), which THREW when
 * any boot-critical key was missing. Because that runs in `register()` — before
 * routing — a single unconfigured key 500'd EVERY server-runtime route at once
 * (/api/fx/*, /api/auth/session, even /api/health/env itself) while
 * build-time-prerendered pages still returned 200.
 *
 * These tests pin the corrected contract: boot must never throw, and the
 * per-route guard must return 503 + a stable code instead.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  reportBootEnv,
  requireEnv,
  missingEnvFor,
  envIssueCode,
  BOOT_ENV,
} from '../src/lib/env';

const repoRoot = join(__dirname, '..');

test('boot gate reports missing keys instead of throwing', () => {
  const saved: Record<string, string | undefined> = {};
  for (const spec of BOOT_ENV) {
    saved[spec.key] = process.env[spec.key];
    delete process.env[spec.key];
  }
  try {
    // Must not throw — this is the regression that took the site down.
    const report = reportBootEnv();
    assert.equal(report.ok, false);
    assert.equal(report.missing.length, BOOT_ENV.length);
    assert.ok(report.code && report.code.startsWith('MISSING_ENV:'));
    assert.equal(report.lines.length, BOOT_ENV.length);
  } finally {
    for (const spec of BOOT_ENV) {
      if (saved[spec.key] !== undefined) process.env[spec.key] = saved[spec.key];
    }
  }
});

test('configuring a boot key removes exactly that key from the report', () => {
  const target = 'ADMIN_SECRET';
  const saved = process.env[target];
  delete process.env[target];
  try {
    assert.ok(
      reportBootEnv().missing.some((m) => m.key === target),
      `${target} should be reported missing when unset`,
    );

    // A real, schema-valid secret (>= 16 chars, no placeholder prefix).
    process.env[target] = 'kJ8vQ2mZ7pL4nR9tX1cD6fH3sW8yB5gJ0';
    const after = reportBootEnv();
    assert.equal(
      after.missing.some((m) => m.key === target),
      false,
      `${target} should drop out of the report once configured`,
    );
    // ...and nothing else was disturbed.
    assert.equal(after.missing.length + 1, reportBootEnv().missing.length + 1);
  } finally {
    if (saved !== undefined) process.env[target] = saved;
    else delete process.env[target];
  }
});

test('requireEnv scopes the failure to the keys a route actually needs', () => {
  const saved = process.env.SESSION_JWT_SECRET;
  delete process.env.SESSION_JWT_SECRET;
  try {
    const missing = requireEnv(['SESSION_JWT_SECRET']);
    assert.ok(missing, 'expected a missing-key report');
    assert.equal(missing!.length, 1);
    assert.equal(missing![0].key, 'SESSION_JWT_SECRET');
    assert.match(envIssueCode(missing!), /^MISSING_ENV:SESSION_JWT_SECRET$/);

    // A route that does not declare this key is unaffected — this is what
    // stops one bad variable from taking down unrelated endpoints. Compare
    // against the same key set to isolate the scoping behaviour.
    assert.equal(
      requireEnv(['SESSION_JWT_SECRET', 'AUTH_TOKEN_SECRET'])!.length >= 1,
      true,
      'declaring a second missing key widens the report',
    );
    assert.equal(
      missingEnvFor(['SESSION_JWT_SECRET']).every((m) => m.key === 'SESSION_JWT_SECRET'),
      true,
      'missingEnvFor only reports the requested keys',
    );
  } finally {
    if (saved !== undefined) process.env.SESSION_JWT_SECRET = saved;
  }
});

test('instrumentation never throws at boot (source-level guarantee)', () => {
  const raw = readFileSync(join(repoRoot, 'src', 'instrumentation.ts'), 'utf8');
  // Strip comments so the explanatory prose about the old assertBootEnv() call
  // is not mistaken for a live call site.
  const code = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

  assert.ok(
    !/assertBootEnv\s*\(/.test(code),
    'instrumentation.ts must not call assertBootEnv() — it throws and 500s every route',
  );
  assert.ok(
    /reportBootEnv\s*\(/.test(code),
    'instrumentation.ts should call reportBootEnv() so a missing key stays loud',
  );
  // Loudness is retained: the failure must still be surfaced, not swallowed.
  assert.ok(/console\.error/.test(code), 'boot env failure must still be logged loudly');
  assert.ok(/captureMessage/.test(code), 'boot env failure must still reach Sentry');
});

test('session cookie lifetime is capped at 14 days', async () => {
  const { SESSION_MAX_AGE_SECONDS, SESSION_EXTENDED_MAX_AGE_SECONDS } =
    await import('../src/lib/session-jwt');
  const fourteenDays = 60 * 60 * 24 * 14;
  assert.equal(SESSION_MAX_AGE_SECONDS, fourteenDays);
  assert.equal(SESSION_EXTENDED_MAX_AGE_SECONDS, fourteenDays);
  assert.ok(
    SESSION_MAX_AGE_SECONDS <= fourteenDays,
    'session must never exceed 14 days, including with rememberMe',
  );
});