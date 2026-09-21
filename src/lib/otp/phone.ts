/**
 * Phone normalization (Phase 1, server-only).
 * E.164 via libphonenumber-js (REQUIRED: npm i libphonenumber-js).
 * Falls back to a digit heuristic ONLY to produce a clear INVALID_PHONE —
 * never to a guessed E.164.
 */
import type { CountryCode } from 'libphonenumber-js';

export interface ParsedPhone {
  e164: string;          // "+237612345678"
  digits: string;        // "237612345678" (lookup key)
  country: string;       // "CM"
  callingCode: string;   // "237"
  national: string;
}

const DIGITS_ONLY = /^\d{7,15}$/;

export async function parsePhone(raw: string, defaultCountry?: string): Promise<ParsedPhone> {
  let lib: typeof import('libphonenumber-js');
  try {
    lib = await import('libphonenumber-js');
  } catch {
    throw new Error('PHONE_LIB_MISSING: run `npm i libphonenumber-js`.');
  }
  const parsed = lib.parsePhoneNumberFromString(raw.trim(), (defaultCountry as CountryCode | undefined) ?? undefined);
  if (!parsed || !parsed.isValid()) throw new Error('INVALID_PHONE');
  const e164 = parsed.number; // "+237..."
  const digits = e164.replace(/^\+/, '');
  if (!DIGITS_ONLY.test(digits)) throw new Error('INVALID_PHONE');
  return {
    e164,
    digits,
    country: parsed.country ?? '',
    callingCode: String(parsed.countryCallingCode ?? ''),
    national: parsed.nationalNumber ?? '',
  };
}

/** Guess default region from geo-detect headers (CM fallback). */
export function defaultRegionFromHeaders(headers: { get: (n: string) => string | null }): string {
  const c =
    headers.get('x-vercel-ip-country') ||
    headers.get('cf-ipcountry') ||
    '';
  const cc = c.toUpperCase().trim();
  return /^[A-Z]{2}$/.test(cc) ? cc : 'CM';
}
