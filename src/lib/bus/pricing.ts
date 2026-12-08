/**
 * @fileOverview EataLyft — Bus Pricing & Multi-Level Commission Engine
 *
 * Single source of truth for ALL bus ticket pricing calculations.
 * Configuration is stored in Firestore at:
 *   system/settings/bus/config
 *
 * The engine applies a fixed EataLyft booking fee of 200 XAF per seat.
 * The entire base fare is credited to the agency. Sub-agent fare splits are retired.
 *
 * Route overrides allow per-route price adjustments without changing the global config.
 *
 * NOTE: This module is pure (no Firestore writes) so it can be reused by the
 * client-side preview UI and the server-side booking transaction alike.
 */

export type BusFeeType = 'percentage' | 'fixed';

export interface BusRouteOverride {
  fromCity: string;
  toCity: string;
  basePrice?: number;
  platformFee?: { type: BusFeeType; value: number };
  agencyCommission?: number;   // % of basePrice retained by the agency
  subAgentCommission?: number; // % of basePrice paid to the booking sub-agent
}

export interface BusConfig {
  defaultBasePrice: number;                  // XAF — fallback when trip.price is missing
  platformFee: { type: BusFeeType; value: number }; // booking fee per seat
  agencyCommission: number;                  // % of basePrice, retained by agency
  subAgentCommission: number;                // % of basePrice, paid to sub-agent (when applicable)
  peakPricingEnabled: boolean;
  peakMultiplier: number;                    // e.g. 1.25
  currency: 'XAF';
  routeOverrides: BusRouteOverride[];
  updatedAt?: any;
  updatedBy?: string;
}

export const DEFAULT_BUS_CONFIG: BusConfig = {
  defaultBasePrice: 5000,
  platformFee: { type: 'fixed', value: 200 },
  agencyCommission: 100,
  subAgentCommission: 0,
  peakPricingEnabled: false,
  peakMultiplier: 1.25,
  currency: 'XAF',
  routeOverrides: [],
};

/* ------------------------------------------------------------------------- */
/*  Loaders                                                                  */
/* ------------------------------------------------------------------------- */

export const BUS_CONFIG_PATH = ['system', 'settings', 'bus', 'config'] as const;

/**
 * Load the bus config from the Admin SDK Firestore.
 * Returns DEFAULT_BUS_CONFIG when the document is missing or malformed.
 */
export async function loadBusConfigAdmin(
  db: FirebaseFirestore.Firestore
): Promise<BusConfig> {
  try {
    const snap = await db.doc('system/settings/bus/config').get();
    if (!snap.exists) return { ...DEFAULT_BUS_CONFIG };
    return mergeBusConfig(snap.data() as Partial<BusConfig>);
  } catch {
    return { ...DEFAULT_BUS_CONFIG };
  }
}

/** Merge a partial config (e.g. from Firestore) over the defaults. */
export function mergeBusConfig(partial: Partial<BusConfig> | null | undefined): BusConfig {
  const p = partial ?? {};
  return {
    ...DEFAULT_BUS_CONFIG,
    ...p,
    // Legacy stored configs may still contain the old 500 XAF fee and 95/5
    // agency/sub-agent split. These are deliberately normalized so old saved
    // settings cannot silently preserve the retired pricing model.
    platformFee: { type: 'fixed', value: 200 },
    agencyCommission: 100,
    subAgentCommission: 0,
    routeOverrides: Array.isArray(p.routeOverrides) ? p.routeOverrides : [],
    currency: 'XAF',
  };
}

/* ------------------------------------------------------------------------- */
/*  Calculation                                                              */
/* ------------------------------------------------------------------------- */

export interface BusBreakdownInput {
  /** Per-seat fare from the trip (or the route override). */
  basePrice: number;
  seatCount: number;
  /** Route info — used to look up an override if any. */
  fromCity?: string;
  toCity?: string;
  isSubAgent: boolean;
  isPeak?: boolean;
  config: BusConfig;
}

export interface BusBreakdownResult {
  /** Per-seat figures (rounded to whole XAF). */
  perSeat: {
    basePrice: number;          // after peak multiplier
    fee: number;                // platform booking fee
    totalCharge: number;        // basePrice + fee
    platformEarning: number;    // == fee
    agencyEarning: number;
    subAgentEarning: number;
  };
  /** Aggregated totals across all seats. */
  totals: {
    basePrice: number;
    fee: number;
    totalCharge: number;
    platformEarning: number;
    agencyEarning: number;
    subAgentEarning: number;
  };
  appliedRoute?: BusRouteOverride;
  appliedPeak: boolean;
  breakdownVersion: 1;
}

/**
 * Calculate the full per-seat + aggregate breakdown for a booking.
 *
 * - Resolves an applicable route override (case-insensitive match on from/to).
 * - Applies peak multiplier when enabled and `isPeak` is true.
 * - Credits 100% of the base fare to the agency; sub-agent splits are disabled.
 * - Charges EataLyft's fixed 200 XAF booking fee per seat.
 */
export function calculateBusBreakdown(input: BusBreakdownInput): BusBreakdownResult {
  const { config } = input;
  const seatCount = Math.max(1, Math.floor(input.seatCount || 1));

  // 1. Find a route override (if any)
  const override = findRouteOverride(config.routeOverrides, input.fromCity, input.toCity);

  // 2. Resolve base price.
  // Priority: trip's own basePrice (set by agency manager / station sub-agent)
  //           > route override (admin-level fallback)
  //           > config default
  // Rationale: when a manager explicitly sets a per-trip fare, it must always
  // be honored on the user-facing pages. Route overrides only kick in when the
  // trip itself has no valid price.
  const baseRaw =
    input.basePrice > 0
      ? input.basePrice
      : (override?.basePrice ?? config.defaultBasePrice);

  // 3. Apply peak multiplier
  const peakOn = !!(config.peakPricingEnabled && input.isPeak);
  const basePrice = peakOn
    ? Math.round(baseRaw * Math.max(1, config.peakMultiplier || 1))
    : Math.round(baseRaw);

  // 4. Fixed platform booking fee — route overrides cannot change it.
  const fee = 200;

  // 5. The full base fare belongs to the agency. The old 95/5 sub-agent
  // distribution is retired; booking attribution is still retained separately.
  const subAgentEarning = 0;
  const agencyEarning = basePrice;
  const platformEarning = fee;
  const totalCharge = basePrice + fee;

  const perSeat = {
    basePrice,
    fee,
    totalCharge,
    platformEarning,
    agencyEarning,
    subAgentEarning,
  };

  const totals = {
    basePrice: perSeat.basePrice * seatCount,
    fee: perSeat.fee * seatCount,
    totalCharge: perSeat.totalCharge * seatCount,
    platformEarning: perSeat.platformEarning * seatCount,
    agencyEarning: perSeat.agencyEarning * seatCount,
    subAgentEarning: perSeat.subAgentEarning * seatCount,
  };

  return {
    perSeat,
    totals,
    appliedRoute: override,
    appliedPeak: peakOn,
    breakdownVersion: 1,
  };
}

/* ------------------------------------------------------------------------- */
/*  Helpers                                                                  */
/* ------------------------------------------------------------------------- */

function clamp(n: number | undefined, min: number, max: number): number {
  const v = typeof n === 'number' && isFinite(n) ? n : 0;
  return Math.max(min, Math.min(max, v));
}

function findRouteOverride(
  overrides: BusRouteOverride[],
  from?: string,
  to?: string
): BusRouteOverride | undefined {
  if (!from || !to || !overrides?.length) return undefined;
  const f = from.trim().toLowerCase();
  const t = to.trim().toLowerCase();
  return overrides.find(
    (o) => (o.fromCity || '').trim().toLowerCase() === f &&
           (o.toCity   || '').trim().toLowerCase() === t
  );
}

/** Validate total commission distribution. Returns true when ≤ 100%. */
export function isValidDistribution(c: Pick<BusConfig, 'agencyCommission' | 'subAgentCommission'>): boolean {
  return (c.agencyCommission ?? 0) + (c.subAgentCommission ?? 0) <= 100;
}

/** Pretty currency formatter for UI previews. */
export function formatXAF(n: number): string {
  return `${Math.round(n).toLocaleString()} XAF`;
}
