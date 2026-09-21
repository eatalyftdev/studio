/**
 * @eatalyft/utils — minor-unit money, formatting, shared Zod validation.
 * No React Native imports: safe for any runtime.
 */
import { z } from 'zod';

const ZERO_DECIMAL = new Set(['XAF', 'XOF', 'JPY']);

export function decimalsFor(code: string, catalogDecimals?: number): number {
  if (typeof catalogDecimals === 'number') return catalogDecimals;
  return ZERO_DECIMAL.has(code.toUpperCase()) ? 0 : 2;
}

/** Major units → integer minor units (XAF 25000 → 25000; USD 10.50 → 1050). */
export function toMinor(major: number, currency: string, catalogDecimals?: number): number {
  return Math.round(major * 10 ** decimalsFor(currency, catalogDecimals));
}

/** Integer minor units → major units. */
export function fromMinor(minor: number, currency: string, catalogDecimals?: number): number {
  return minor / 10 ** decimalsFor(currency, catalogDecimals);
}

/** Format integer minor units in locale currency style. */
export function formatMinor(
  minor: number,
  currency: string,
  locale = 'fr-CM',
  catalogDecimals?: number,
): string {
  const code = currency.toUpperCase();
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(
      fromMinor(minor, code, catalogDecimals),
    );
  } catch {
    return `${fromMinor(minor, code, catalogDecimals).toLocaleString(locale)} ${code}`;
  }
}

/** Convert XAF-minor at an XAF→target rate into target minor units. */
export function convertXafMinor(amountMinorXaf: number, rateXafToTarget: number, targetDecimals: number): number {
  return Math.round(amountMinorXaf * rateXafToTarget * 10 ** targetDecimals);
}

/** Countdown ms remaining for a quote expiry ISO timestamp (clamped ≥ 0). */
export function quoteCountdownMs(expiresAt: string, now = Date.now()): number {
  return Math.max(0, new Date(expiresAt).getTime() - now);
}

// ── Shared validation ────────────────────────────────────────────────

export const phoneSchema = z.string().trim().min(9).max(20).regex(/^[+\d][\d\s-]*$/, 'Invalid phone');

export const amountMinorSchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const currencySchema = z.string().length(3).transform((s) => s.toUpperCase());

export const listingInputSchema = z.object({
  kind: z.enum(['rent', 'sale', 'wanted', 'hotel', 'other']),
  title: z.string().trim().min(8).max(120),
  priceMinor: amountMinorSchema,
  currency: currencySchema,
  countryCode: z.string().length(2),
  city: z.string().trim().min(2).max(80),
  neighborhood: z.string().max(80).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export const hotelSearchSchema = z.object({
  city: z.string().trim().min(2).max(80),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guests: z.number().int().min(1).max(16),
});
