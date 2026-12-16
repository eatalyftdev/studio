import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSessionRecordValid, resolveSessionRole } from '../src/lib/auth/session-claims';

test('accepts a verified JWT when optional Firestore session metadata is absent', () => {
  assert.equal(isSessionRecordValid({ valid: true, uid: 'admin-1' }, { uid: 'admin-1', role: 'admin' }), true);
});

test('rejects explicitly revoked sessions', () => {
  assert.equal(isSessionRecordValid({ valid: false, uid: 'admin-1', role: 'admin' }, { uid: 'admin-1', role: 'admin' }), false);
});

test('rejects a session record belonging to a different uid', () => {
  assert.equal(isSessionRecordValid({ valid: true, uid: 'other-user', role: 'admin' }, { uid: 'admin-1', role: 'admin' }), false);
});

test('rejects a populated session role that differs from the signed JWT', () => {
  assert.equal(isSessionRecordValid({ valid: true, uid: 'admin-1', role: 'customer' }, { uid: 'admin-1', role: 'admin' }), false);
});

test('compares canonical role aliases consistently', () => {
  assert.equal(isSessionRecordValid({ valid: true, uid: 'admin-1', role: 'super_admin' }, { uid: 'admin-1', role: 'superadmin' }), true);
});

test('does not allow a requested admin role to elevate an ordinary Firebase user', () => {
  assert.equal(resolveSessionRole({ requestedRole: 'admin' }), 'customer');
  assert.equal(resolveSessionRole({ requestedRole: 'super_admin' }), 'customer');
});

test('accepts staff roles from trusted Firebase custom claims', () => {
  assert.equal(resolveSessionRole({ claimRole: 'super_admin', requestedRole: 'customer' }), 'superadmin');
});

test('uses the Firestore admin profile as the staff role source', () => {
  assert.equal(resolveSessionRole({ adminRole: 'wallet_operator', requestedRole: 'admin' }), 'wallet_operator');
});

test('bootstrap identity resolves to superadmin', () => {
  assert.equal(resolveSessionRole({ requestedRole: 'customer', isBootstrapAdmin: true }), 'superadmin');
});
