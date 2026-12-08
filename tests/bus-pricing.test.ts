import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateBusBreakdown,
  DEFAULT_BUS_CONFIG,
  mergeBusConfig,
} from '../src/lib/bus/pricing';

test('bus ticket pricing charges exactly 200 XAF per seat', () => {
  const result = calculateBusBreakdown({
    basePrice: 5000,
    seatCount: 2,
    isSubAgent: false,
    config: DEFAULT_BUS_CONFIG,
  });

  assert.equal(result.perSeat.fee, 200);
  assert.equal(result.totals.fee, 400);
  assert.equal(result.totals.totalCharge, 10_400);
  assert.equal(result.totals.platformEarning, 400);
});

test('full bus base fare is credited to the agency even for sub-agent bookings', () => {
  const result = calculateBusBreakdown({
    basePrice: 5000,
    seatCount: 3,
    isSubAgent: true,
    config: DEFAULT_BUS_CONFIG,
  });

  assert.equal(result.totals.agencyEarning, 15_000);
  assert.equal(result.totals.subAgentEarning, 0);
});

test('legacy stored bus settings cannot restore the old 500 XAF / 95-5 split', () => {
  const config = mergeBusConfig({
    platformFee: { type: 'fixed', value: 500 },
    agencyCommission: 95,
    subAgentCommission: 5,
    routeOverrides: [{
      fromCity: 'Bamenda',
      toCity: 'Douala',
      platformFee: { type: 'fixed', value: 500 },
      agencyCommission: 95,
      subAgentCommission: 5,
    }],
  });

  const result = calculateBusBreakdown({
    basePrice: 6000,
    seatCount: 1,
    fromCity: 'Bamenda',
    toCity: 'Douala',
    isSubAgent: true,
    config,
  });

  assert.equal(result.perSeat.fee, 200);
  assert.equal(result.perSeat.agencyEarning, 6000);
  assert.equal(result.perSeat.subAgentEarning, 0);
});
