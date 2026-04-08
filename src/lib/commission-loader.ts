/**
 * @fileOverview EataLyft — Server-Side Commission Rate Loader
 *
 * Reads live commission rates from Firestore (Admin SDK).
 * Falls back to the engine defaults if rates are not configured.
 * Results are cached per cold-start to avoid repeated Firestore reads.
 */

import { DEFAULT_COMMISSION_RATES, ServiceType, CommissionRate } from './commission-engine';

let rateCache: Record<ServiceType, CommissionRate> | null = null;
let cacheExpiresAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Returns the live commission rates from Firestore, merged with defaults.
 * Results are cached for 5 minutes to reduce DB reads.
 */
export async function loadCommissionRates(): Promise<Record<ServiceType, CommissionRate>> {
  const now = Date.now();

  if (rateCache && now < cacheExpiresAt) {
    return rateCache;
  }

  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();

    if (!db) {
      return { ...DEFAULT_COMMISSION_RATES };
    }

    const snap = await db.collection('system').doc('settings').collection('commissions').doc('rates').get();

    if (!snap.exists) {
      return { ...DEFAULT_COMMISSION_RATES };
    }

    const data = snap.data() as Record<string, any>;
    const merged = { ...DEFAULT_COMMISSION_RATES } as Record<ServiceType, CommissionRate>;

    for (const service of Object.keys(DEFAULT_COMMISSION_RATES) as ServiceType[]) {
      if (data[service]) {
        merged[service] = {
          ...DEFAULT_COMMISSION_RATES[service],
          ...data[service],
        };
      }
    }

    rateCache = merged;
    cacheExpiresAt = now + CACHE_TTL_MS;
    return merged;
  } catch (err) {
    console.warn('[CommissionLoader] Failed to load rates from Firestore, using defaults:', err);
    return { ...DEFAULT_COMMISSION_RATES };
  }
}

/**
 * Invalidate the in-memory cache (call after admin saves new rates).
 */
export function invalidateCommissionCache(): void {
  rateCache = null;
  cacheExpiresAt = 0;
}
