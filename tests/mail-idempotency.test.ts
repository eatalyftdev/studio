/**
 * mail-idempotency.test.ts — email dedupe decision (ITEM 3: one confirmation).
 * Exercises the pure `decideClaim` state machine only.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { decideClaim, EMAIL_IDEMPOTENCY_TTL_MS } from '../src/lib/mail/idempotency';

const NOW = 1_000_000;

test('absent record is fresh', () => {
  assert.equal(decideClaim(null, NOW), 'fresh');
});

test('already-sent record is suppressed', () => {
  assert.equal(decideClaim({ status: 'sent' }, NOW), 'sent');
});

test('a recent in-flight claim blocks a duplicate', () => {
  const rec = { status: 'sending', claimedAtMs: NOW - 1_000 };
  assert.equal(decideClaim(rec, NOW), 'in_flight');
});

test('an in-flight claim older than the TTL is reclaimed as fresh', () => {
  const rec = { status: 'sending', claimedAtMs: NOW - EMAIL_IDEMPOTENCY_TTL_MS - 1 };
  assert.equal(decideClaim(rec, NOW), 'fresh');
});

test('a claim at exactly the TTL boundary is still in flight', () => {
  const rec = { status: 'sending', claimedAtMs: NOW - EMAIL_IDEMPOTENCY_TTL_MS };
  assert.equal(decideClaim(rec, NOW), 'in_flight');
});

test('a sending claim with no timestamp is fresh (legacy/crash)', () => {
  assert.equal(decideClaim({ status: 'sending' }, NOW), 'fresh');
});

test('custom ttl is honoured', () => {
  const rec = { status: 'sending', claimedAtMs: NOW - 500 };
  assert.equal(decideClaim(rec, NOW, 100), 'fresh');
  assert.equal(decideClaim(rec, NOW, 1_000), 'in_flight');
});
