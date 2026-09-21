/**
 * notify-push.test.ts — Phase 2 pure-logic tests (token ids, chunking, taxonomies).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  tokenDocId, chunk, classifyExpoError, classifyWebpushStatus, classifyFcmError,
} from '../src/lib/notify/tokens';

test('token doc ids are stable, hex, and differ per token', () => {
  const a = tokenDocId('ExponentPushToken[abc]');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, tokenDocId('ExponentPushToken[abc]'));
  assert.notEqual(a, tokenDocId('ExponentPushToken[abd]'));
  assert.ok(!a.includes('Exponent'), 'no raw token material in the id');
});

test('chunk respects the Expo 100-ticket cap', () => {
  const items = Array.from({ length: 250 }, (_, i) => i);
  const parts = chunk(items, 100);
  assert.deepEqual(parts.map((p) => p.length), [100, 100, 50]);
  assert.deepEqual(chunk([], 100), []);
});

test('expo errors: dead tokens pruned, rate limits retried', () => {
  assert.equal(classifyExpoError('error', 'DeviceNotRegistered').action, 'revoke');
  assert.equal(classifyExpoError('ok', '').action, 'ok');
  assert.equal(classifyExpoError('error', 'TooManyRequests').action, 'retry');
});

test('webpush statuses follow RFC 8030 (404/410 gone, 429/5xx retry)', () => {
  assert.equal(classifyWebpushStatus(201).action, 'ok');
  assert.equal(classifyWebpushStatus(404).action, 'revoke');
  assert.equal(classifyWebpushStatus(410).action, 'revoke');
  assert.equal(classifyWebpushStatus(429).action, 'retry');
  assert.equal(classifyWebpushStatus(503).action, 'retry');
  assert.equal(classifyWebpushStatus(400).action, 'retry');
});

test('fcm errors: unregistered pruned, transient retried', () => {
  assert.equal(classifyFcmError('messaging/registration-token-not-registered').action, 'revoke');
  assert.equal(classifyFcmError('messaging/invalid-argument').action, 'revoke');
  assert.equal(classifyFcmError('messaging/unavailable').action, 'retry');
});
