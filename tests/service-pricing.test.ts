import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateBoxoOrderPrice,
  calculateBusTicketPrice,
  calculatePlatformPrice,
  DEFAULT_SERVICE_PRICING_POLICY,
} from '../src/lib/pricing/service-pricing';

test('Boxo order applies 2% service markup and 2% Platform Fee', () => {
  const quote = calculateBoxoOrderPrice('giftcards', 10_000, DEFAULT_SERVICE_PRICING_POLICY, new Date('2026-12-08T12:00:00.000Z'));
  assert.equal(quote.baseAmount, 10_000);
  assert.equal(quote.serviceMarkupAmount, 200);
  assert.equal(quote.platformFeeAmount, 200);
  assert.equal(quote.totalFeeAmount, 400);
  assert.equal(quote.customerTotal, 10_400);
  assert.equal(quote.totalFeePercent, 4);
  assert.equal(quote.createdAt, '2026-12-08T12:00:00.000Z');
});

test('Boxo combined fee is rejected outside the configured 3–5% band', () => {
  const policy = {
    ...DEFAULT_SERVICE_PRICING_POLICY,
    platformFeePercent: 4,
  };
  assert.throws(() => calculateBoxoOrderPrice('esim', 10_000, policy), /BOXO_COMBINED_FEE_OUT_OF_RANGE/);
});

test('general Platform Fee applies to eligible services', () => {
  const quote = calculatePlatformPrice('maviance_bill', 12_500);
  assert.equal(quote.platformFeeAmount, 250);
  assert.equal(quote.customerTotal, 12_750);
  assert.equal(quote.serviceMarkupAmount, 0);
});

test('bus ticket pricing never adds the general Platform Fee', () => {
  const quote = calculateBusTicketPrice(5_000);
  assert.equal(quote.platformFeeAmount, 0);
  assert.equal(quote.totalFeeAmount, 0);
  assert.equal(quote.customerTotal, 5_000);
});

test('invalid amounts and percentages fail closed', () => {
  assert.throws(() => calculatePlatformPrice('maviance_airtime', -1), /INVALID_BASE_AMOUNT/);
  const policy = { ...DEFAULT_SERVICE_PRICING_POLICY, platformFeePercent: 101 };
  assert.throws(() => calculatePlatformPrice('maviance_data', 1_000, policy), /INVALID_PRICING_POLICY/);
});
