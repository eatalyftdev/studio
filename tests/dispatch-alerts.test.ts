/**
 * dispatch-alerts.test.ts — Phase 3 pure-logic tests (escalation predicate).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_ESCALATE_MIN, isEscalationDue } from '../src/lib/notify/order-workflow';

test('alerts escalate after N minutes unacknowledged', () => {
  const now = Date.now();
  const min = 5 * 60_000;
  assert.equal(isEscalationDue(now - min - 1000, now, 5), true);
  assert.equal(isEscalationDue(now - min + 60_000, now, 5), false);
  assert.equal(isEscalationDue(now - min, now, 5), true); // boundary inclusive
});

test('escalation guards junk input and honours admin override', () => {
  const now = Date.now();
  assert.equal(isEscalationDue(Number.NaN, now, 5), false);
  assert.equal(isEscalationDue(now - 3600_000, now, 0), false);
  assert.equal(isEscalationDue(now - 3600_000, now, -1), false);
  assert.equal(isEscalationDue(now - 2 * 60_000, now, 1), true); // admin set 1 min
  assert.equal(DEFAULT_ESCALATE_MIN, 5);
});
