import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

/**
 * Interim guard for the confirmed-unguarded admin routes (bottleneck #10).
 * These are static assertions on the route source — a cheap tripwire so the
 * guards cannot be silently dropped before the full redesign in
 * docs/SECURITY-ADMIN-SURFACES-DESIGN.md lands.
 */
function read(rel: string): string {
  return readFileSync(rel, 'utf8');
}

const WRAPPED = [
  'src/app/api/admin/email-templates/route.ts',
  'src/app/api/admin/users/search/route.ts',
  'src/app/api/admin/migration-status/route.ts',
  'src/app/api/admin/whatsapp/broadcast/route.ts',
];

const PROD_DISABLED = [
  'src/app/api/admin/db-setup/route.ts',
  'src/app/api/admin/migration-status/route.ts',
];

const WAHA_RETIRED = [
  'src/app/api/admin/waha/check/route.ts',
  'src/app/api/admin/waha/qr/route.ts',
  'src/app/api/admin/waha/restart/route.ts',
  'src/app/api/admin/waha/status/route.ts',
];

test('confirmed-unguarded admin routes are wrapped in withAdminAuth', () => {
  for (const rel of WRAPPED) {
    const src = read(rel);
    assert.match(src, /withAdminAuth/, `${rel} must import/use withAdminAuth`);
    assert.match(
      src,
      /export const (GET|POST|PUT|DELETE|PATCH) = withAdminAuth\(/,
      `${rel} must export a withAdminAuth-wrapped handler`,
    );
  }
});

test('operational admin tools are disabled in production', () => {
  for (const rel of PROD_DISABLED) {
    const src = read(rel);
    assert.match(
      src,
      /process\.env\.NODE_ENV === 'production'/,
      `${rel} must gate on NODE_ENV === 'production'`,
    );
    assert.match(src, /status: 404/, `${rel} must return 404 in production`);
  }
});

test('retired WAHA routes stay retired (410)', () => {
  for (const rel of WAHA_RETIRED) {
    const src = read(rel);
    assert.match(src, /WAHA_RETIRED/, `${rel} must stay retired`);
    assert.match(src, /status: 410/, `${rel} must return 410`);
  }
});

test('whatsapp/broadcast requires an admin, not just any authenticated user', () => {
  const src = read('src/app/api/admin/whatsapp/broadcast/route.ts');
  assert.match(src, /export const POST = withAdminAuth\(/);
  assert.doesNotMatch(
    src,
    /verifyIdToken/,
    'broadcast must not hand-roll token verification; withAdminAuth enforces admin',
  );
});
