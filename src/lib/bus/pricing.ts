/**
 * EataLyft bus-ticket pricing policy.
 *
 * Customer total = agency-set trip fare + 200 XAF per ticketed seat.
 * The agency receives 100% of the base fare. No sub-agent split, peak
 * multiplier or route override is enabled by the agreed product policy.
 */

export interface BusConfig {
  currency: 'XAF';
  platformFeePerSeat: 200;
  agencyBaseFareSharePercent: 100;
  subAgentCommissionPercent: 0;
}

export const DEFAULT_BUS_CONFIG: Readonly<BusConfig> = Object.freeze({
  currency: 'XAF',
  platformFeePerSeat: 200,
  agencyBaseFareSharePercent: 100,
  subAgentCommissionPercent: 0,
});

export interface BusBreakdownInput {
  /** Per-seat trip fare supplied by the agency/station. */
  basePrice: number;
  seatCount: number;
}

export interface BusBreakdownResult {
  perSeat: {
    basePrice: number;
    fee: 200;
    totalCharge: number;
    platformEarning: 200;
    agencyEarning: number;
    subAgentEarning: 0;
  };
  totals: {
    basePrice: number;
    fee: number;
    totalCharge: number;
    platformEarning: number;
    agencyEarning: number;
    subAgentEarning: 0;
  };
  breakdownVersion: 2;
}

export function calculateBusBreakdown(input: BusBreakdownInput): BusBreakdownResult {
  const basePrice = Math.round(Number(input.basePrice));
  const seatCount = Math.floor(Number(input.seatCount));
  if (!Number.isSafeInteger(basePrice) || basePrice < 0) throw new Error('INVALID_BUS_BASE_FARE');
  if (!Number.isSafeInteger(seatCount) || seatCount < 1 || seatCount > 12) {
    throw new Error('INVALID_BUS_SEAT_COUNT');
  }

  const fee = DEFAULT_BUS_CONFIG.platformFeePerSeat;
  const perSeat = {
    basePrice,
    fee,
    totalCharge: basePrice + fee,
    platformEarning: fee,
    agencyEarning: basePrice,
    subAgentEarning: 0 as const,
  };
  return {
    perSeat,
    totals: {
      basePrice: basePrice * seatCount,
      fee: fee * seatCount,
      totalCharge: (basePrice + fee) * seatCount,
      platformEarning: fee * seatCount,
      agencyEarning: basePrice * seatCount,
      subAgentEarning: 0,
    },
    breakdownVersion: 2,
  };
}

export function formatXAF(value: number): string {
  return `${Math.round(value).toLocaleString('en-US')} XAF`;
}
