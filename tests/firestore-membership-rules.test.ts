import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const RULES = path.join(ROOT, 'firestore.rules');

function rules(): string {
  return fs.readFileSync(RULES, 'utf8');
}

test('no manifest data lives in Firestore (Supabase only by design)', () => {
  const src = rules();
  assert.ok(!/bus_manifest|manifest_pdf|trip-manifests/.test(src), 'manifests must not appear in Firestore rules');
});

test('users cannot grant themselves a role through their own doc', () => {
  const src = rules();
  const at = src.indexOf('match /users/{userId} {');
  assert.ok(at > -1, 'users rules block present');
  const block = src.slice(at, at + 1400);
  assert.ok(block.includes("hasAny(['role'])"), 'role field must be guarded on write');
  assert.ok(/resource\.data\.role == resource\.data\.role/.test(block) || block.includes('isAdmin()'), 'unchanged role must still allow owner edits, changed role admin-only');
});

test('station reads are agency-staff scoped (agency A cannot read B)', () => {
  const src = rules();
  assert.ok(src.includes('isAgencyStaff(agencyId)') || src.includes('isSubAgentOf(agencyId)'), 'stations must be staff-scoped');
  assert.ok(src.includes('managedAgencyId'), 'sub-agent membership pins the agency');
});

test('sub-agent reads are scoped (self, agency owner, admin)', () => {
  const src = rules();
  const i = src.indexOf('match /sub_agents/{subAgentId}');
  assert.ok(i > -1, 'sub_agents rules present');
  const block = src.slice(i, i + 900);
  assert.ok(block.includes('uid() == subAgentId'), 'self read allowed');
  assert.ok(block.includes('isAgencyOwner(resource.data.managedAgencyId)'), 'agency owner read allowed');
  assert.ok(!/allow list: if true|allow list: if isSignedIn\(\)/.test(block), 'no open listing of sub-agents');
});

test('promo ads are admin-only (customers read via the feed API)', () => {
  const src = rules();
  const i = src.indexOf('match /promo_ads/{adId}');
  assert.ok(i > -1, 'promo_ads rules present');
  const block = src.slice(i, i + 500);
  assert.ok(block.includes('isAdmin()'), 'promo_ads gated to admins');
  assert.ok(!/allow read: if (true|isSignedIn)/.test(block), 'no customer read path');
});

test('promo track dedupes are server-only', () => {
  const src = rules();
  const i = src.indexOf('match /promo_track_dedupes/{markerId}');
  assert.ok(i > -1, 'dedupe rules present');
  assert.ok(src.slice(i, i + 300).includes('if false'), 'no client access');
});

test('admin docs are super-admin gated on write', () => {
  const src = rules();
  const i = src.indexOf('match /admins/{adminId}');
  const block = src.slice(i, i + 500);
  assert.ok(block.includes('isSuperAdmin()'), 'admin writes require super-admin');
});
