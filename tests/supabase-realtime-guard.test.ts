import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createRealtimeGuard,
  reconnectDelay,
  publishRealtimeState,
  readRealtimeState,
  subscribeRealtimeState,
  DEFAULT_MAX_ATTEMPTS,
  DEFAULT_MAX_DELAY_MS,
  type RealtimeGuardState,
} from '../src/lib/supabase-realtime-guard';

/**
 * realtime-js reconnects forever against an unreachable host. These pin the
 * two properties that stop that: the delay ladder is capped, and the retry
 * budget is finite.
 */

const deterministic = () => 0.5; // pins jitter to its midpoint -> exact cap

test('delay grows exponentially and stops growing once capped', () => {
  const seen: number[] = [];
  for (let t = 1; t <= 20; t++) seen.push(reconnectDelay(t, { random: deterministic }));

  for (const d of seen) assert.ok(d <= DEFAULT_MAX_DELAY_MS, `${d} exceeded cap`);
  assert.ok(seen[0] < seen[3], 'must grow while below the cap');

  // With jitter pinned, a saturated ladder must be flat — if it still creeps
  // upward the cap is not actually being applied.
  const tail = seen.slice(12);
  assert.ok(
    tail.every((d) => d === tail[0]),
    `delay still moving at the tail: ${tail.join(', ')}`,
  );
  assert.ok(tail[0] >= DEFAULT_MAX_DELAY_MS / 2 && tail[0] <= DEFAULT_MAX_DELAY_MS);
});

test('a single attempt stays within [cap/2, cap] under jitter', () => {
  const cap = 8000;
  const low = reconnectDelay(9, { maxDelayMs: cap, random: () => 0 });
  const high = reconnectDelay(9, { maxDelayMs: cap, random: () => 1 });
  assert.equal(low, cap / 2);
  assert.equal(high, cap);
});

test('tries below 1 are treated as 1 rather than producing a 0ms retry', () => {
  // base 500ms, t=1 -> 500ms, jitter pinned to midpoint -> 375ms.
  assert.equal(reconnectDelay(0, { random: deterministic }), 375);
  assert.equal(reconnectDelay(-5, { random: deterministic }), 375);
});

test('reports retrying with a bounded next delay on each failure', () => {
  const guard = createRealtimeGuard({ random: deterministic, maxDelayMs: 10_000 });
  assert.equal(guard.getState().status, 'idle');

  const d1 = guard.reconnectAfterMs(1);
  assert.equal(guard.getState().status, 'retrying');
  assert.equal(guard.getState().attempts, 1);
  assert.equal(guard.getState().nextDelayMs, d1);
  assert.ok(d1 <= 10_000);

  guard.reconnectAfterMs(2);
  assert.equal(guard.getState().attempts, 2);
  assert.ok(guard.getState().nextDelayMs! >= d1, 'delay must not shrink');
});

test('gives up after maxAttempts, fires onGiveUp exactly once, and stays degraded', () => {
  let fires = 0;
  const guard = createRealtimeGuard({
    maxAttempts: 4,
    random: deterministic,
    onGiveUp: () => {
      fires++;
    },
  });

  for (let t = 1; t <= 3; t++) guard.reconnectAfterMs(t);
  assert.equal(guard.getState().status, 'retrying', 'must not give up early');
  assert.equal(fires, 0);

  guard.reconnectAfterMs(4);
  assert.equal(guard.getState().status, 'degraded');
  assert.equal(fires, 1);
  assert.ok(guard.getState().stoppedAt, 'stoppedAt must be recorded');

  // The library keeps calling this; it must never re-fire or resurrect retrying.
  guard.reconnectAfterMs(5);
  guard.reconnectAfterMs(6);
  assert.equal(fires, 1, 'onGiveUp fired more than once');
  assert.equal(guard.getState().status, 'degraded');
});

test('give-up passes the attempt count through', () => {
  let seen = 0;
  const guard = createRealtimeGuard({
    maxAttempts: 7,
    random: deterministic,
    onGiveUp: (info) => {
      seen = info.attempts;
    },
  });
  for (let t = 1; t <= 7; t++) guard.reconnectAfterMs(t);
  assert.equal(seen, 7);
});

test('a successful heartbeat resets the ladder so blips are not cumulative', () => {
  const guard = createRealtimeGuard({ maxAttempts: 3, random: deterministic });
  guard.reconnectAfterMs(1);
  guard.reconnectAfterMs(2);
  assert.equal(guard.getState().attempts, 2);

  guard.markConnected();
  assert.equal(guard.getState().status, 'connected');
  assert.equal(guard.getState().attempts, 0);
  assert.equal(guard.getState().nextDelayMs, null);

  // Budget is whole again: two more failures still do not trip the cap.
  guard.reconnectAfterMs(1);
  guard.reconnectAfterMs(2);
  assert.equal(guard.getState().status, 'retrying');
});

test('subscribers are notified of status transitions and can unsubscribe', () => {
  const guard = createRealtimeGuard({ random: deterministic, maxAttempts: 2 });
  const seen: RealtimeGuardState[] = [];
  const off = guard.subscribe((s) => seen.push(s));

  guard.reconnectAfterMs(1);
  guard.reconnectAfterMs(2);
  assert.ok(seen.some((s) => s.status === 'retrying'));
  assert.ok(seen.some((s) => s.status === 'degraded'));

  const before = seen.length;
  off();
  guard.reconnectAfterMs(3);
  assert.equal(seen.length, before, 'unsubscribed listener still notified');
});

test('a throwing subscriber does not break the guard', () => {
  const guard = createRealtimeGuard({ random: deterministic });
  guard.subscribe(() => {
    throw new Error('bad listener');
  });
  assert.doesNotThrow(() => guard.reconnectAfterMs(1));
  assert.equal(guard.getState().status, 'retrying');
});

test('defaults are finite, so an unreachable host cannot be retried forever', () => {
  assert.ok(Number.isFinite(DEFAULT_MAX_ATTEMPTS) && DEFAULT_MAX_ATTEMPTS > 0);
  assert.ok(Number.isFinite(DEFAULT_MAX_DELAY_MS));
});

test('the shared store publishes and unsubscribes', () => {
  const seen: RealtimeGuardState[] = [];
  const off = subscribeRealtimeState((s) => seen.push(s));

  const next: RealtimeGuardState = {
    status: 'degraded',
    attempts: 8,
    nextDelayMs: 30_000,
    stoppedAt: '2026-10-06T00:00:00.000Z',
  };
  publishRealtimeState(next);

  assert.equal(seen.length, 1);
  assert.equal(readRealtimeState().status, 'degraded');

  off();
  publishRealtimeState({ ...next, status: 'connected' });
  assert.equal(seen.length, 1, 'unsubscribed store listener still notified');
});
