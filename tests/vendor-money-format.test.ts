import assert from 'node:assert/strict';
import test from 'node:test';
import { formatXafWhole, toWholeXaf, usdDisplay } from '../src/lib/money';

test('vendor money formats as whole XAF (no decimals)', () => {
  assert.equal(formatXafWhole(12345), '12,345 XAF');
  assert.equal(formatXafWhole(0), '0 XAF');
  assert.equal(formatXafWhole(null), '0 XAF');
  assert.equal(formatXafWhole(undefined), '0 XAF');
});

test('fractional minor units are floored, never rounded up', () => {
  assert.equal(formatXafWhole(12345.99), '12,345 XAF');
  assert.equal(formatXafWhole(99.9), '99 XAF');
  assert.equal(toWholeXaf(12345.99), 12345);
  assert.ok(Number.isInteger(toWholeXaf(12345.99)));
});

test('large balances group correctly', () => {
  assert.equal(formatXafWhole(2500000), '2,500,000 XAF');
});

test('USD display is approximate, timestamped, and hides when stale', () => {
  const now = Date.now();
  const fresh = new Date(now - 3600_000).toISOString();
  const got = usdDisplay(10000, [{ base: 'XAF', quote: 'USD', rate: 0.0016, fetchedAt: fresh }], now);
  assert.ok(got && got.text.startsWith('~$'), 'converted amount labelled approximate');
  assert.equal(got!.fetchedAt, fresh);
  // Inverse pair works too.
  const inv = usdDisplay(655957, [{ base: 'USD', quote: 'XAF', rate: 655.957, fetchedAt: fresh }], now);
  assert.ok(inv && inv.text.startsWith('~$'));
  // Stale, missing, or future rates hide the chip.
  assert.equal(usdDisplay(10000, [{ base: 'XAF', quote: 'USD', rate: 0.0016, fetchedAt: new Date(now - 48 * 3600_000).toISOString() }], now), null);
  assert.equal(usdDisplay(10000, [], now), null);
  assert.equal(usdDisplay(10000, [{ base: 'EUR', quote: 'USD', rate: 1.1, fetchedAt: fresh }], now), null);
});
