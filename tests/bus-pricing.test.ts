import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateBusBreakdown, DEFAULT_BUS_CONFIG } from '../src/lib/bus/pricing';

test('charges exactly 200 XAF per ticketed seat', () => {
  const result = calculateBusBreakdown({ basePrice: 5000, seatCount: 2 });
  assert.equal(DEFAULT_BUS_CONFIG.platformFeePerSeat, 200);
  assert.equal(result.perSeat.fee, 200);
  assert.equal(result.totals.fee, 400);
  assert.equal(result.totals.totalCharge, 10_400);
  assert.equal(result.totals.platformEarning, 400);
});

test('credits 100% of the base fare to the agency for all ticketed seats', () => {
  const result = calculateBusBreakdown({ basePrice: 5000, seatCount: 3 });
  assert.equal(result.totals.agencyEarning, 15_000);
  assert.equal(result.totals.subAgentEarning, 0);
  assert.equal(result.totals.platformEarning, 600);
});

test('does not allow invalid base fares or seat counts', () => {
  assert.throws(() => calculateBusBreakdown({ basePrice: -1, seatCount: 1 }), /INVALID_BUS_BASE_FARE/);
  assert.throws(() => calculateBusBreakdown({ basePrice: 1000, seatCount: 0 }), /INVALID_BUS_SEAT_COUNT/);
  assert.throws(() => calculateBusBreakdown({ basePrice: 1000, seatCount: 13 }), /INVALID_BUS_SEAT_COUNT/);
});
