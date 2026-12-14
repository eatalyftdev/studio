/**
 * EataLyft central service-pricing policy.
 *
 * All values are whole XAF. The browser may display quotes from this module's
 * server-generated snapshots, but must never calculate or persist fees itself.
 * Bus tickets are excluded from the general Platform Fee.
 */

export type BoxoServiceCategory = 'esim' | 'giftcards' | 'games' | 'billpay' | 'hotels' | 'other';
export type PricedService =
  | 'ride' | 'food' | 'parcel' | 'handyman' | 'nanny' | 'hotel'
  | 'maviance_airtime' | 'maviance_data' | 'maviance_bill' | 'maviance_voucher'
  | 'maviance_subscription' | 'boxo' | 'bus_ticket';

export interface ServicePricingPolicy {
  version: number;
  platformFeePercent: number;
  boxoMarkupPercent: Record<BoxoServiceCategory, number>;
  boxoCombinedFeeMinPercent: number;
  boxoCombinedFeeMaxPercent: number;
}

export interface PriceSnapshot {
  pricingVersion: number;
  service: PricedService;
  currency: 'XAF';
  baseAmount: number;
  serviceMarkupPercent: number;
  serviceMarkupAmount: number;
  platformFeePercent: number;
  platformFeeAmount: number;
  totalFeeAmount: number;
  totalFeePercent: number;
  customerTotal: number;
  createdAt: string;
}

export const DEFAULT_SERVICE_PRICING_POLICY: ServicePricingPolicy = {
  version: 1,
  platformFeePercent: 2,
  boxoMarkupPercent: {
    esim: 2,
    giftcards: 2,
    games: 2,
    billpay: 2,
    hotels: 2,
    other: 2,
  },
  boxoCombinedFeeMinPercent: 3,
  boxoCombinedFeeMaxPercent: 5,
};

export function mergeServicePricingPolicy(
  partial?: Partial<ServicePricingPolicy> | null,
): ServicePricingPolicy {
  const p = partial ?? {};
  return {
    ...DEFAULT_SERVICE_PRICING_POLICY,
    ...p,
    version: Math.max(1, Math.floor(Number(p.version ?? DEFAULT_SERVICE_PRICING_POLICY.version))),
    boxoMarkupPercent: {
      ...DEFAULT_SERVICE_PRICING_POLICY.boxoMarkupPercent,
      ...(p.boxoMarkupPercent ?? {}),
    },
    // The 3–5% Boxo combined-fee guardrail is a platform policy, not an admin
    // control. Admins can adjust the components but cannot disable the guard.
    boxoCombinedFeeMinPercent: 3,
    boxoCombinedFeeMaxPercent: 5,
  };
}

export function validateServicePricingPolicy(policy: ServicePricingPolicy): void {
  assertPercent(policy.platformFeePercent, 'platformFeePercent');
  for (const category of Object.keys(DEFAULT_SERVICE_PRICING_POLICY.boxoMarkupPercent) as BoxoServiceCategory[]) {
    const markup = policy.boxoMarkupPercent[category];
    assertPercent(markup, `boxoMarkupPercent.${category}`);
    const combined = markup + policy.platformFeePercent;
    if (combined < 3 || combined > 5) {
      throw new Error(`BOXO_COMBINED_FEE_OUT_OF_RANGE:${category}`);
    }
  }
}

function assertPercent(value: number, field: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`INVALID_PRICING_POLICY:${field}`);
  }
}

function assertAmount(amount: number): number {
  const normalized = Math.floor(Number(amount));
  if (!Number.isFinite(normalized) || normalized < 0) {
    throw new Error('INVALID_BASE_AMOUNT');
  }
  return normalized;
}

function makeSnapshot(input: {
  service: PricedService;
  baseAmount: number;
  serviceMarkupPercent: number;
  platformFeePercent: number;
  policy: ServicePricingPolicy;
  now?: Date;
}): PriceSnapshot {
  const baseAmount = assertAmount(input.baseAmount);
  assertPercent(input.serviceMarkupPercent, 'serviceMarkupPercent');
  assertPercent(input.platformFeePercent, 'platformFeePercent');

  const serviceMarkupAmount = Math.round(baseAmount * input.serviceMarkupPercent / 100);
  const platformFeeAmount = Math.round(baseAmount * input.platformFeePercent / 100);
  const totalFeeAmount = serviceMarkupAmount + platformFeeAmount;
  const totalFeePercent = input.serviceMarkupPercent + input.platformFeePercent;

  return {
    pricingVersion: input.policy.version,
    service: input.service,
    currency: 'XAF',
    baseAmount,
    serviceMarkupPercent: input.serviceMarkupPercent,
    serviceMarkupAmount,
    platformFeePercent: input.platformFeePercent,
    platformFeeAmount,
    totalFeeAmount,
    totalFeePercent,
    customerTotal: baseAmount + totalFeeAmount,
    createdAt: (input.now ?? new Date()).toISOString(),
  };
}

/** General platform fee for all eligible services; bus tickets are excluded. */
export function calculatePlatformPrice(
  service: Exclude<PricedService, 'boxo' | 'bus_ticket'>,
  baseAmount: number,
  policy: ServicePricingPolicy = DEFAULT_SERVICE_PRICING_POLICY,
  now?: Date,
): PriceSnapshot {
  return makeSnapshot({
    service,
    baseAmount,
    serviceMarkupPercent: 0,
    platformFeePercent: policy.platformFeePercent,
    policy,
    now,
  });
}

/**
 * Boxo uses two separately disclosed components, but the combined charge must
 * stay within the configured 3–5% band. Defaults are 2% markup + 2% Platform Fee.
 */
export function calculateBoxoOrderPrice(
  category: BoxoServiceCategory,
  baseAmount: number,
  policy: ServicePricingPolicy = DEFAULT_SERVICE_PRICING_POLICY,
  now?: Date,
): PriceSnapshot {
  const markup = policy.boxoMarkupPercent[category];
  const totalPercent = markup + policy.platformFeePercent;
  if (
    !Number.isFinite(totalPercent) ||
    totalPercent < policy.boxoCombinedFeeMinPercent ||
    totalPercent > policy.boxoCombinedFeeMaxPercent
  ) {
    throw new Error('BOXO_COMBINED_FEE_OUT_OF_RANGE');
  }
  return makeSnapshot({
    service: 'boxo',
    baseAmount,
    serviceMarkupPercent: markup,
    platformFeePercent: policy.platformFeePercent,
    policy,
    now,
  });
}

/** Explicit bus helper: no general platform fee is ever added to bus tickets. */
export function calculateBusTicketPrice(baseAmount: number, now?: Date): PriceSnapshot {
  return makeSnapshot({
    service: 'bus_ticket',
    baseAmount,
    serviceMarkupPercent: 0,
    platformFeePercent: 0,
    policy: DEFAULT_SERVICE_PRICING_POLICY,
    now,
  });
}
