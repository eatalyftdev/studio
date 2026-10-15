/**
 * Money formatting — XAF is a 0-decimal currency (see ARCHITECTURE.md §11).
 * Every display path floors to whole units; money-moving logic never uses
 * floats. UI code formats via these helpers, never ad-hoc toFixed/toLocale.
 */

/** Whole-XAF display string, e.g. 12345.67 → "12,345 XAF". */
export function formatXafWhole(minor: number | null | undefined): string {
  const v = Math.floor(Number(minor) || 0);
  return `${v.toLocaleString('en-US')} XAF`;
}

/** Coerce any input to whole-XAF minor units (integer). */
export function toWholeXaf(minor: number | null | undefined): number {
  return Math.floor(Number(minor) || 0);
}

export interface FxRateRow {
  base: string;
  quote: string;
  rate: number;
  fetchedAt?: string;
}

/**
 * XAF→USD display conversion (display ONLY, never money logic).
 * Returns null when no usable rate exists OR the freshest rate is older
 * than maxAgeMs (stale rates hide the chip instead of misleading).
 */
export function usdDisplay(
  xafMinor: number,
  rates: FxRateRow[] | null | undefined,
  nowMs = Date.now(),
  maxAgeMs = 24 * 3600_000,
): { text: string; fetchedAt: string } | null {
  if (!Array.isArray(rates)) return null;
  let usdPerXaf: number | null = null;
  let fetchedAt: string | null = null;
  for (const r of rates) {
    if (r.base === 'XAF' && r.quote === 'USD' && Number(r.rate) > 0) {
      usdPerXaf = Number(r.rate);
      fetchedAt = r.fetchedAt ?? null;
      break;
    }
  }
  if (usdPerXaf === null) {
    for (const r of rates) {
      if (r.base === 'USD' && r.quote === 'XAF' && Number(r.rate) > 0) {
        usdPerXaf = 1 / Number(r.rate);
        fetchedAt = r.fetchedAt ?? null;
        break;
      }
    }
  }
  if (usdPerXaf === null) return null;
  if (fetchedAt) {
    const age = nowMs - new Date(fetchedAt).getTime();
    if (!Number.isFinite(age) || age > maxAgeMs || age < 0) return null;
  }
  return { text: `~$${(Math.floor(xafMinor) * usdPerXaf).toFixed(2)}`, fetchedAt: fetchedAt ?? '' };
}
