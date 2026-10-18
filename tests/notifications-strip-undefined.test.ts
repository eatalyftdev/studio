/**
 * notifications-strip-undefined.test.ts — audit-log write hygiene (ITEM 2).
 * Guards that an optional `undefined` field (messageId / error) is dropped
 * before the Firestore write instead of rejecting it.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { stripUndefined } from '../src/lib/notifications';

test('stripUndefined drops undefined fields and keeps the rest', () => {
  const out = stripUndefined({ a: 1, b: undefined, c: 'x', d: 0, e: null });
  assert.deepEqual(Object.keys(out).sort(), ['a', 'c', 'd', 'e']);
  assert.equal(out.a, 1);
  assert.equal(out.d, 0);
  assert.equal(out.e, null);
});

test('stripUndefined on an all-undefined object yields no keys', () => {
  const out = stripUndefined({ messageId: undefined, error: undefined });
  assert.equal(Object.keys(out).length, 0);
});
