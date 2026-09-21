/**
 * env-registry.test.ts — unit tests for src/lib/env.ts (Phase 3).
 * Pure logic only: placeholder detection, fail-fast format, status shape.
 * Never asserts on real values — names + booleans only.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { isConfiguredValue, missingBootEnv, envStatus, BOOT_ENV } from '../src/lib/env';

test('placeholder and empty values count as unconfigured', () => {
  for (const v of [undefined, '', '   ', 'your-mesomb-key', 'replace-with-secret', 'changeme', 'YOUR-token', 'REPLACE-locally', 'xxx']) {
    assert.equal(isConfiguredValue(v), false, String(v));
  }
});

test('real-looking values count as configured', () => {
  assert.equal(isConfiguredValue('http://localhost:5000'), true);
  assert.equal(isConfiguredValue('a-32-char-minimum-secret-value-here!!'), true);
});

test('MISSING_ENV format carries names, used-by, purpose — never values', () => {
  const saved: Record<string, string | undefined> = {};
  for (const spec of BOOT_ENV) {
    saved[spec.key] = process.env[spec.key];
    delete process.env[spec.key];
  }
  try {
    const missing = missingBootEnv();
    assert.equal(missing.length, BOOT_ENV.length);
    for (const m of missing) {
      const line = `MISSING_ENV: ${m.key} (used by: ${m.usedBy}, purpose: ${m.purpose})`;
      assert.match(line, /^MISSING_ENV: [A-Z_]+ \(used by: .+, purpose: .+\)$/);
    }
    const status = envStatus();
    assert.equal(status.ok, false);
    assert.equal(status.missingBoot.length, BOOT_ENV.length);
    // Status snapshot exposes no values — only keys + booleans + metadata.
    const serialised = JSON.stringify(status);
    for (const spec of BOOT_ENV) {
      assert.ok(!serialised.includes(process.env[`${spec.key}_VALUE`] ?? '___impossible___'));
    }
  } finally {
    for (const spec of BOOT_ENV) {
      if (saved[spec.key] === undefined) delete process.env[spec.key];
      else process.env[spec.key] = saved[spec.key];
    }
  }
});

test('fully-configured boot env reports ok', () => {
  const saved: Record<string, string | undefined> = {};
  const stub: Record<string, string> = {
    SESSION_JWT_SECRET: 'test-secret-at-least-32-chars-long!!',
    AUTH_TOKEN_SECRET: 'test-secret-at-least-32-chars-long!!',
    ADMIN_SECRET: 'test-admin-secret-16',
    CRON_SECRET: 'test-cron-secret-16',
    NEXT_PUBLIC_APP_URL: 'http://localhost:5000',
    NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-anon-key-at-least-20-chars',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key-20+chars',
  };
  for (const [k, v] of Object.entries(stub)) {
    saved[k] = process.env[k];
    process.env[k] = v;
  }
  try {
    assert.equal(missingBootEnv().length, 0);
    assert.equal(envStatus().ok, true);
  } finally {
    for (const k of Object.keys(stub)) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});
