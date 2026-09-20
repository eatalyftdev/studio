/**
 * EataLyft FX — Geo Helpers (pure, unit-tested)
 *
 * Country detection chain used by GET /api/fx/detect. No I/O here — the
 * route supplies header values and performs the Supabase lookup; everything
 * branchable lives in these pure functions.
 */

export const HOME_COUNTRY = 'CM';
export const HOME_CURRENCY = 'XAF';

/** Static fallback map mirroring the seeded `country_currency_map`. */
export const COUNTRY_CURRENCY_FALLBACK: Record<string, string> = {
  CM: 'XAF', GA: 'XAF', GQ: 'XAF', TD: 'XAF', CF: 'XAF', CG: 'XAF',
  SN: 'XOF', BF: 'XOF', CI: 'XOF', ML: 'XOF', NE: 'XOF', TG: 'XOF', BJ: 'XOF', GW: 'XOF',
  US: 'USD', GB: 'GBP',
  FR: 'EUR', DE: 'EUR', ES: 'EUR', IT: 'EUR', BE: 'EUR', PT: 'EUR', NL: 'EUR', LU: 'EUR',
  CH: 'CHF', NG: 'NGN', GH: 'GHS', KE: 'KES', ZA: 'ZAR', CA: 'CAD',
  CN: 'CNY', JP: 'JPY', AE: 'AED', SA: 'SAR', MA: 'MAD', IN: 'INR',
};

export type DetectionSource = 'override' | 'header' | 'accept-language' | 'default';

export interface GeoSignals {
  override?: string | null;
  vercelCountry?: string | null;
  cfCountry?: string | null;
  acceptLanguage?: string | null;
}

const COUNTRY_RE = /^[A-Z]{2}$/;

export function normalizeCountry(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const v = raw.toUpperCase().trim();
  return COUNTRY_RE.test(v) ? v : null;
}

/** First Accept-Language tag's region subtag: `fr-CM,…` → `CM`. */
export function regionFromAcceptLanguage(header: string | null | undefined): string | null {
  if (!header) return null;
  const first = header.split(',')[0]?.trim() ?? '';
  const region = first.split('-')[1]?.toUpperCase().replace(/[^A-Z]/g, '');
  return region && region.length === 2 ? region : null;
}

export function detectCountry(signals: GeoSignals): { country: string; via: DetectionSource } {
  const override = normalizeCountry(signals.override);
  if (override) return { country: override, via: 'override' };
  const header = normalizeCountry(signals.vercelCountry) ?? normalizeCountry(signals.cfCountry);
  if (header) return { country: header, via: 'header' };
  const region = regionFromAcceptLanguage(signals.acceptLanguage);
  if (region) return { country: region, via: 'accept-language' };
  return { country: HOME_COUNTRY, via: 'default' };
}

/** Static-map currency resolution (route prefers the Supabase map first). */
export function fallbackCurrencyFor(country: string): { currency: string; isSupported: boolean } {
  return {
    currency: COUNTRY_CURRENCY_FALLBACK[country] ?? HOME_CURRENCY,
    isSupported: country === HOME_COUNTRY,
  };
}
