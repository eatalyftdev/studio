import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveAdminContext } from '../src/lib/api-auth';

/**
 * Regression coverage for the admin-guard consistency fix.
 *
 * Previously `/api/auth/session` honoured NEXT_PUBLIC_ADMIN_UID while every
 * `withAdminAuth` route only honoured ADMIN_UID, so the designated super-admin
 * was granted a session and then handed a silent 403 by the API guard.
 *
 * Only the env-driven grant paths are asserted here — they return before any
 * Firestore access, so the test is deterministic and offline.
 */

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
  const keys = ['ADMIN_UID', 'NEXT_PUBLIC_ADMIN_UID'] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  return (async () => {
    try {
      for (const [k, v] of Object.entries(vars)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      await fn();
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  })();
}

test('ADMIN_UID grants super_admin via the admin_uid path', () =>
  withEnv({ ADMIN_UID: 'env-uid-1', NEXT_PUBLIC_ADMIN_UID: undefined }, async () => {
    const ctx = await resolveAdminContext('env-uid-1');
    assert.ok(ctx, 'designated ADMIN_UID should resolve');
    assert.equal(ctx!.grantedBy, 'admin_uid');
    assert.equal(ctx!.isSuperAdmin, true);
    assert.equal(ctx!.role, 'super_admin');
    assert.deepEqual(ctx!.permissions, ['*']);
  }));

test('NEXT_PUBLIC_ADMIN_UID is honoured when ADMIN_UID is unset', async () => {
  await withEnv({ ADMIN_UID: undefined, NEXT_PUBLIC_ADMIN_UID: 'pub-uid' }, async () => {
    const ctx = await resolveAdminContext('pub-uid');
    assert.equal(ctx?.grantedBy, 'admin_uid');
    assert.equal(ctx?.isSuperAdmin, true);
  });
});

test('ADMIN_UID takes precedence over NEXT_PUBLIC_ADMIN_UID', async () => {
  await withEnv({ ADMIN_UID: 'primary-uid', NEXT_PUBLIC_ADMIN_UID: 'secondary-uid' }, async () => {
    const ctx = await resolveAdminContext('primary-uid');
    assert.equal(ctx?.grantedBy, 'admin_uid');
  });
});