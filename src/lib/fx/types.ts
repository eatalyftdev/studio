/**
 * EataLyft FX — Shared Types (Phase 2: Rate Engine)
 *
 * Money rule (platform-wide): balances and quote amounts are INTEGER MINOR
 * UNITS (1 XAF = 1 minor, 1 USD = 100 minor). Exchange *rates* are
 * NUMERIC(24,10)-style decimals — never floats for money, plain numbers
 * for rates. XAF is the base currency; EUR is the cross-rate pivot.
 */

/** One directional rate: 1 unit of `base` = `rate` units of `quote`. */
export interface FxRatePoint {
  base: string;
  quote: string;
  rate: number;
  source: string;
  fetchedAt: string; // ISO timestamp
  expiresAt: string | null;
  isManualOverride: boolean;
}

/** Provider output: units of each currency per 1 unit of pivot. */
export interface FxPivotRates {
  /** e.g. { USD: 1.0842, XAF: 655.957 } with pivot EUR. Always includes pivot: 1. */
  rates: Record<string, number>;
  fetchedAt: string; // ISO timestamp
}

/**
 * FX rate provider adapter — mirrors `src/lib/payments/providers/registry.ts`.
 * New market-data sources are added by registering an adapter; the engine
 * never touches HTTP or SDKs directly.
 */
export interface FxProvider {
  id: string;
  label: string;
  /** False when the provider is not configured (missing key, disabled). */
  ready: () => boolean;
  /**
   * Fetch market rates quoted against `pivot` (engine always uses EUR).
   * Throw on failure — the engine falls through to the next provider.
   */
  fetchPivotRates: (pivot: string) => Promise<FxPivotRates>;
}

/** Engine tuning knobs — mirror of Supabase `app_settings` fx_* keys. */
export interface FxEngineConfig {
  pivot: string;
  refreshIntervalSeconds: number;
  staleAfterSeconds: number;
  deviationThresholdPct: number;
  quoteTtlSeconds: number;
  majorPairs: string[];
}

export const DEFAULT_FX_CONFIG: FxEngineConfig = {
  pivot: 'EUR',
  refreshIntervalSeconds: 900,
  staleAfterSeconds: 3600,
  deviationThresholdPct: 2.0,
  quoteTtlSeconds: 60,
  majorPairs: ['EUR-XAF', 'USD-XAF', 'GBP-XAF', 'EUR-XOF'],
};

/** Per-currency display metadata needed for minor-unit math. */
export interface FxCurrencyInfo {
  code: string;
  decimalPlaces: number;
  isActive: boolean;
}

/** Margin row — mirror of Supabase `fx_margins`. */
export interface FxMargin {
  spreadPercent: number;
  fixedFeeMinor: number;
  minQuoteMinor: number | null;
  maxQuoteMinor: number | null;
}

export const ZERO_MARGIN: FxMargin = {
  spreadPercent: 0,
  fixedFeeMinor: 0,
  minQuoteMinor: null,
  maxQuoteMinor: null,
};

export interface RefreshSummary {
  provider: string;
  fetchedAt: string;
  skippedAsFresh: boolean;
  pairsWritten: number;
  pairsSkippedOverride: number;
  pairsRejectedDeviation: string[];
  durationMs: number;
}

/** Signed, short-lived conversion quote returned by POST /api/fx/quote. */
export interface SignedFxQuote {
  quoteId: string;
  from: string;
  to: string;
  amountMinor: number;
  quotedMinor: number;
  /** Customer rate actually applied (market rate minus spread). */
  rateUsed: number;
  marketRate: number;
  spreadPercent: number;
  fixedFeeMinor: number;
  expiresAt: string; // ISO timestamp
  signature: string; // HMAC-SHA256 over the canonical payload
}

export type FxQuoteErrorCode =
  | 'UNKNOWN_CURRENCY'
  | 'INVALID_AMOUNT'
  | 'STALE_RATES'
  | 'RATE_UNAVAILABLE'
  | 'BELOW_MINIMUM'
  | 'LIMIT_EXCEEDED'
  | 'QUOTE_EXPIRED'
  | 'QUOTE_NOT_CONFIGURED';
