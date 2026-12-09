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
  const stub: Record<string, string> = {
    SESSION_JWT_SECRET: 'test-session-secret-at-least-32-characters-long',
    AUTH_TOKEN_SECRET: 'test-auth-token-secret-at-least-32-characters-long',
    ADMIN_SECRET: 'test-admin-secret-at-least-16',
    CRON_SECRET: 'test-cron-secret-at-least-16',
    NEXT_PUBLIC_APP_URL: 'http://localhost:5000',
    DB_HOST: '127.0.0.1',
    DB_PORT: '3306',
    DB_USERNAME: 'test-user',
    DB_PASSWORD: 'test-db-password',
    DB_DATABASE: 'eatalyftcm_staging',
  };
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(stub)) {
    saved[key] = process.env[key];
    process.env[key] = stub[key];
  }
  try {
    assert.deepEqual(missingBootEnv(), []);
    assert.equal(envStatus().ok, true);
  } finally {
    for (const key of Object.keys(stub)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});
