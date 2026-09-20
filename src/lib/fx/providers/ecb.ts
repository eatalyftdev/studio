/**
 * EataLyft FX — ECB Euro Reference Rates Adapter
 *
 * Free, keyless daily feed: https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml
 * Quotes every currency per 1 EUR — exactly the engine's pivot. Parsed with a
 * targeted regex (no XML dependency); failures throw so the engine can fall
 * through to the BEAC peg provider.
 */
import type { FxProvider, FxPivotRates } from '../types';

const DEFAULT_ECB_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const FETCH_TIMEOUT_MS = 8_000;

/** Matches <Cube currency='USD' rate='1.0842'/> (single or double quotes). */
const CUBE_RE = /<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([0-9.]+)['"]/g;

export function parseEcbXml(xml: string): Record<string, number> {
  const rates: Record<string, number> = { EUR: 1 };
  for (const match of xml.matchAll(CUBE_RE)) {
    const value = Number(match[2]);
    if (Number.isFinite(value) && value > 0) rates[match[1]] = value;
  }
  return rates;
}

export const ecbProvider: FxProvider = {
  id: 'ecb',
  label: 'ECB euro foreign exchange reference rates',
  ready: () => process.env.FX_ECB_DISABLED !== 'true',
  async fetchPivotRates(pivot: string): Promise<FxPivotRates> {
    if (pivot !== 'EUR') {
      throw new Error(`ECB feed is EUR-based by construction (got pivot ${pivot})`);
    }
    const url = process.env.FX_ECB_URL?.trim() || DEFAULT_ECB_URL;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`ECB HTTP ${res.status}`);
      const xml = await res.text();
      const rates = parseEcbXml(xml);
      // Sanity: a real ECB payload carries 30+ currencies.
      if (Object.keys(rates).length < 10) throw new Error('ECB payload too small — refusing to publish');
      return { rates, fetchedAt: new Date().toISOString() };
    } finally {
      clearTimeout(timer);
    }
  },
};
