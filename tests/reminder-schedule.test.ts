import assert from 'node:assert/strict';
import test from 'node:test';
import {
  REMINDER_MIN_HOURS,
  REMINDER_MAX_HOURS,
  inReminderCronWindow,
  reminderEligibility,
  reminderWindowMs,
} from '../src/lib/mail/reminder-schedule';
import { reminderWindowOk } from '../src/lib/mail/triggers';

const H = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 0, 10, 12, 0, 0);

test('the cron window is 24h–36h out, inclusive', () => {
  const { fromMs, toMs } = reminderWindowMs(NOW);
  assert.equal(fromMs, NOW + REMINDER_MIN_HOURS * H);
  assert.equal(toMs, NOW + REMINDER_MAX_HOURS * H);
  assert.equal(inReminderCronWindow(NOW + 23 * H, NOW), false);
  assert.equal(inReminderCronWindow(NOW + 24 * H, NOW), true);
  assert.equal(inReminderCronWindow(NOW + 30 * H, NOW), true);
  assert.equal(inReminderCronWindow(NOW + 36 * H, NOW), true);
  assert.equal(inReminderCronWindow(NOW + 36 * H + 1, NOW), false);
  assert.equal(inReminderCronWindow(NOW - H, NOW), false);
  assert.equal(inReminderCronWindow(null, NOW), false);
});

test('a ticket is reminded once (idempotent via reminderSentAt)', () => {
  const dep = NOW + 30 * H;
  assert.deepEqual(reminderEligibility({}, dep, NOW), { send: true });
  assert.deepEqual(
    reminderEligibility({ reminderSentAt: '2026-01-09T00:00:00Z' }, dep, NOW),
    { send: false, reason: 'already-sent' },
  );
  assert.deepEqual(
    reminderEligibility({ reminderSentAt: { seconds: 1 } }, dep, NOW),
    { send: false, reason: 'already-sent' },
  );
});

test('cancelled and refunded tickets are skipped', () => {
  for (const status of ['cancelled', 'refunded', 'canceled']) {
    assert.deepEqual(
      reminderEligibility({ status }, NOW + 30 * H, NOW),
      { send: false, reason: 'cancelled' },
    );
  }
});

test('unpaid tickets are skipped', () => {
  assert.deepEqual(
    reminderEligibility({ paymentStatus: 'pending' }, NOW + 30 * H, NOW),
    { send: false, reason: 'unpaid' },
  );
  assert.deepEqual(reminderEligibility({ paymentStatus: 'paid' }, NOW + 30 * H, NOW), { send: true });
});

test('outside-window tickets are skipped (a late run never emails a departed trip)', () => {
  assert.deepEqual(reminderEligibility({}, NOW + 10 * H, NOW), { send: false, reason: 'outside-window' });
  assert.deepEqual(reminderEligibility({}, NOW - H, NOW), { send: false, reason: 'outside-window' });
});

test('the sender-side guard also refuses a departed trip', () => {
  const departed = new Date(NOW - H).toISOString();
  assert.equal(reminderWindowOk(departed, new Date(NOW)), false);
  const soon = new Date(NOW + 30 * H).toISOString();
  assert.equal(reminderWindowOk(soon, new Date(NOW)), true);
});
