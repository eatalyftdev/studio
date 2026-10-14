import assert from 'node:assert/strict';
import test from 'node:test';
import { formatXafWhole, toWholeXaf } from '../src/lib/money';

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
