import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { ROLE_CONFIG, type EatalyftRole } from '../src/lib/auth/role-config';
import { SESSION_ROLE_COLLECTIONS } from '../src/lib/auth/session-role-fallback';

const root = resolve(import.meta.dirname, '..');
const collections = new Set(SESSION_ROLE_COLLECTIONS.map((entry) => entry.collection));

test('every self-signup role collection can resolve a session without claims', () => {
  for (const [role, config] of Object.entries(ROLE_CONFIG) as Array<[EatalyftRole, (typeof ROLE_CONFIG)[EatalyftRole]]>) {
    if (!config.allowSelfSignup || role === 'customer') continue;
    assert.ok(
      collections.has(config.collection),
      `${role} writes to ${config.collection}, which the session fallback cannot read`,
    );
  }
});

test('hotel signup collection is explicitly covered', () => {
  assert.ok(collections.has('hotels'), 'hotel signup and the session fallback must agree on the hotels collection');
});

test('no collection is listed twice', () => {
  assert.equal(collections.size, SESSION_ROLE_COLLECTIONS.length);
});

test('the client role resolver reads every session fallback collection', () => {
  const source = readFileSync(join(root, 'src/lib/resolve-user-role.ts'), 'utf8');
  for (const { collection } of SESSION_ROLE_COLLECTIONS) {
    assert.match(
      source,
      new RegExp(`col:\\s*'${collection}'`),
      `resolve-user-role.ts is missing ${collection}; claim-less signups will fall back to customer`,
    );
  }
});
