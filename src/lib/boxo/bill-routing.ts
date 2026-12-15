import { DEFAULT_BOXO_MARKUP_PERCENT } from './registry';

// ── Constants ──

/** Cameroon local billers settled in XAF through Smobilpay/Maviance (zero FX spread). */
export const CAMEROON_LOCAL_BILLERS = [
  'ENEO',
  'CAMWATER',
  'Canal+',
  'MTN Airtime',
  'Orange Airtime',
] as const;

/** Strict FX lock applied to international (Boxo) bill payments, seconds. */
export const INTERNATIONAL_BILL_FX_LOCK_SECONDS = 20;

// ── Types ──

export type BillProvider = 'maviance' | 'boxo';

export interface BillRoute {
  provider: BillProvider;
  biller: string;
  country: string;
  currency: string;
  fxSpreadPercent: number;
  markupPercent: number;
  fxLockSeconds: number;
}

export interface BillRouteInput {
  biller?: string | null;
  country?: string | null;
  currency?: string | null;
}

// ── Helpers ──

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const LOCAL_BILLER_KEYS = new Set(CAMEROON_LOCAL_BILLERS.map(normalizeKey));
const LOCAL_COUNTRY_KEYS = new Set(['cm', 'cmr', 'cameroon']);

function isCameroonLocal(input: BillRouteInput): boolean {
  const billerKey = normalizeKey(input.biller ?? '');
  const countryKey = normalizeKey(input.country ?? '');
  const currency = (input.currency ?? '').trim().toUpperCase();

  if (billerKey && LOCAL_BILLER_KEYS.has(billerKey)) return true;
  // MTN/Orange airtime variants (e.g. "MTN MoMo Airtime", "Orange CM Airtime").
  if (
    billerKey.includes('airtime') &&
    (billerKey.includes('mtn') || billerKey.includes('orange'))
  ) {
    return true;
  }
  // Any biller billed in XAF to a Cameroon destination is local.
  if (currency === 'XAF' && LOCAL_COUNTRY_KEYS.has(countryKey)) return true;
  if (LOCAL_COUNTRY_KEYS.has(countryKey) && billerKey && LOCAL_BILLER_KEYS.has(billerKey)) return true;
  return false;
}

/**
 * Routes a bill payment: Cameroon local bills/airtime (ENEO, CAMWATER,
 * Canal+, MTN/Orange Airtime) settle through Smobilpay/Maviance in XAF with
 * zero FX spread; everything else routes through Boxo with the standard 2%
 * markup and a strict 20s FX lock.
 */
export function routeBillPayment(input: BillRouteInput): BillRoute {
  const biller = (input.biller ?? '').trim();
  const country = (input.country ?? '').trim().toUpperCase();

  if (isCameroonLocal(input)) {
    return {
      provider: 'maviance',
      biller,
      country: country || 'CM',
      currency: 'XAF',
      fxSpreadPercent: 0,
      markupPercent: 0,
      fxLockSeconds: 0,
    };
  }

  return {
    provider: 'boxo',
    biller,
    country,
    currency: (input.currency ?? '').trim().toUpperCase() || 'XAF',
    fxSpreadPercent: 0,
    markupPercent: DEFAULT_BOXO_MARKUP_PERCENT,
    fxLockSeconds: INTERNATIONAL_BILL_FX_LOCK_SECONDS,
  };
}
