/**
 * EataLyft FX — Store Layer (Phase 2)
 *
 * Read/write seam for all FX data. Firestore is authoritative. Every helper
 * degrades gracefully when a backend is unconfigured: Firestore → Redis cache
 * → hardcoded default.
 *
 * Server-only — imports firebase-admin.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import { safeGetJSON, safeSetJSON } from '@/lib/redis/helpers';
import type {
  FxCurrencyInfo,
  FxEngineConfig,
  FxMargin,
  FxRatePoint,
  SignedFxQuote,
} from './types';
import { DEFAULT_FX_CONFIG, ZERO_MARGIN } from './types';

export const FX_KEYS = {
  config: 'fx:config',
  catalog: 'fx:catalog',
  rates: 'fx:rates:current',
  /**
   * Last-known-good rate snapshot. Kept far longer than `rates` (7 days vs 5
   * minutes) so a provider outage, an expired 300s cache, or an unreachable
   * Firestore still serves the last board we successfully fetched
   * instead of an empty rate list.
   */
  ratesLastKnown: 'fx:rates:lastKnown',
  lastRefresh: 'fx:meta:lastRefresh',
  lockRefresh: 'fx:lock:refresh',
  margin: (base: string, quote: string) => `fx:margin:${base}:${quote}`,
  quote: (id: string) => `fx:quote:${id}`,
} as const;

/** TTL for the short-lived current-rates cache. */
const RATES_CACHE_TTL_SECONDS = 300;
/** TTL for the last-known-good snapshot used as the final fallback. */
const RATES_LAST_KNOWN_TTL_SECONDS = 60 * 60 * 24 * 7;

const PAIR = (base: string, quote: string) => `${base}_${quote}`;

// ── Engine config (Firestore app_settings → defaults) ──────────────────────

function toNumber(value: unknown, fallback: number): number {
  const n = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(n) ? (n as number) : fallback;
}

export async function loadFxConfig(): Promise<FxEngineConfig> {
  const cached = await safeGetJSON<FxEngineConfig>(FX_KEYS.config);
  if (cached) return { ...DEFAULT_FX_CONFIG, ...cached };
  let raw: Record<string, unknown> = {};
  try {
    const db = getAdminFirestore();
    if (db) {
      const doc = await db.collection('system').doc('app_settings').get();
      if (doc.exists) {
        const d = doc.data() as Record<string, unknown>;
        for (const key of [
          'fx_pivot_currency',
          'fx_refresh_interval_seconds',
          'fx_stale_after_seconds',
          'fx_deviation_threshold_percent',
          'fx_quote_ttl_seconds',
          'fx_major_pairs',
        ]) {
          if (d[key] !== undefined) raw[key] = d[key];
        }
      }
    }
  } catch {
    // mirror unreachable — defaults apply
  }
  const majors = Array.isArray(raw.fx_major_pairs)
    ? (raw.fx_major_pairs as unknown[]).map(String)
    : DEFAULT_FX_CONFIG.majorPairs;
  const config: FxEngineConfig = {
    pivot: typeof raw.fx_pivot_currency === 'string' ? (raw.fx_pivot_currency as string) : 'EUR',
    refreshIntervalSeconds: toNumber(raw.fx_refresh_interval_seconds, DEFAULT_FX_CONFIG.refreshIntervalSeconds),
    staleAfterSeconds: toNumber(raw.fx_stale_after_seconds, DEFAULT_FX_CONFIG.staleAfterSeconds),
    deviationThresholdPct: toNumber(raw.fx_deviation_threshold_percent, DEFAULT_FX_CONFIG.deviationThresholdPct),
    quoteTtlSeconds: toNumber(raw.fx_quote_ttl_seconds, DEFAULT_FX_CONFIG.quoteTtlSeconds),
    majorPairs: majors.length > 0 ? majors : DEFAULT_FX_CONFIG.majorPairs,
  };
  await safeSetJSON(FX_KEYS.config, config, 300);
  return config;
}

// ── Currency catalog (decimal places for minor-unit math) ────────────────────

const FALLBACK_DECIMALS: Record<string, number> = { XAF: 0, XOF: 0, JPY: 0 };

export async function loadFxCatalog(): Promise<Map<string, FxCurrencyInfo>> {
  const cached = await safeGetJSON<FxCurrencyInfo[]>(FX_KEYS.catalog);
  if (cached) return new Map(cached.map((c) => [c.code, c]));

  let list: FxCurrencyInfo[] = [];
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('system').doc('currencies').collection('list').get();
      // Canonical shape is system/currencies/{code}; also accept a grouped list.
      if (!snap.empty) {
        list = snap.docs.map((d) => ({
          code: d.id,
          decimalPlaces: Number(d.data()?.decimalPlaces ?? d.data()?.decimal_places ?? 2),
          isActive: d.data()?.isActive !== false && d.data()?.is_active !== false,
        }));
      } else {
        const direct = await db.collection('system').doc('currencies').get();
        const obj = direct.data() ?? {};
        list = Object.entries(obj)
          .filter(([, v]) => v && typeof v === 'object')
          .map(([code, v]: [string, any]) => ({
            code,
            decimalPlaces: Number(v.decimalPlaces ?? v.decimal_places ?? 2),
            isActive: v.isActive !== false && v.is_active !== false,
          }));
      }
    }
  } catch {
    // fall through to hardcoded fallback
  }

  if (list.length > 0) await safeSetJSON(FX_KEYS.catalog, list, 600);
  return new Map(list.map((c) => [c.code, c]));
}

export function decimalsFor(catalog: Map<string, FxCurrencyInfo>, code: string): number {
  return catalog.get(code)?.decimalPlaces ?? FALLBACK_DECIMALS[code] ?? 2;
}

// ── Display catalog (selector UI) ────────────────────────────────────────────

export interface FxCurrencyDisplay extends FxCurrencyInfo {
  name: string;
  symbol: string;
  icon: string;
  isSelectable: boolean;
}

/** Seeded-currency fallback so the selector works before the mirror is live. */
const FALLBACK_DISPLAY: FxCurrencyDisplay[] = [
  { code: 'XAF', name: 'Central African CFA Franc', symbol: 'FCFA', icon: '🇨🇲', decimalPlaces: 0, isActive: true, isSelectable: true },
  { code: 'XOF', name: 'West African CFA Franc', symbol: 'FCFA', icon: '🌍', decimalPlaces: 0, isActive: true, isSelectable: true },
  { code: 'EUR', name: 'Euro', symbol: '€', icon: '🇪🇺', decimalPlaces: 2, isActive: true, isSelectable: true },
  { code: 'USD', name: 'US Dollar', symbol: '$', icon: '🇺🇸', decimalPlaces: 2, isActive: true, isSelectable: true },
  { code: 'GBP', name: 'British Pound', symbol: '£', icon: '🇬🇧', decimalPlaces: 2, isActive: true, isSelectable: true },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', icon: '🇳🇬', decimalPlaces: 2, isActive: true, isSelectable: true },
];

export async function loadCurrencyCatalog(): Promise<FxCurrencyDisplay[]> {
  const cached = await safeGetJSON<FxCurrencyDisplay[]>(`${FX_KEYS.catalog}:display`);
  if (cached && cached.length > 0) return cached;
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('system').doc('currencies').collection('list').get();
      if (!snap.empty) {
        const list: FxCurrencyDisplay[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            code: d.id,
            name: String(data.name ?? d.id),
            symbol: String(data.symbol ?? d.id),
            icon: String(data.icon ?? '💱'),
            decimalPlaces: Number(data.decimalPlaces ?? data.decimal_places ?? 2),
            isActive: true,
            isSelectable: data.is_selectable_by_users !== false && data.is_selectable !== false,
          };
        });
        await safeSetJSON(`${FX_KEYS.catalog}:display`, list, 600);
        return list;
      }
    }
  } catch {
    // fall through to seeded fallback
  }
  return FALLBACK_DISPLAY;
}

// ── Current rates ────────────────────────────────────────────────────────────

function toRatePoint(base: string, quote: string, v: any): FxRatePoint {
  return {
    base,
    quote,
    rate: Number(v.rate ?? v.value ?? 0),
    source: String(v.source ?? 'unknown'),
    fetchedAt: String(v.fetchedAt ?? v.fetched_at ?? new Date(0).toISOString()),
    expiresAt: (v.expiresAt ?? v.expires_at ?? null) as string | null,
    isManualOverride: Boolean(v.isManualOverride ?? v.is_manual_override ?? false),
  };
}

/**
 * Rate resolution order (first non-empty wins):
 *   1. Redis short cache (5 min)
 *   2. Firestore `system/rates/current` (authoritative)
 *   3. Redis last-known-good snapshot (7 days)
 *
 * Never throws. Returns [] only when every tier is empty, so the public FX
 * endpoints can answer with a degraded payload instead of a 5xx.
 */
export async function loadCurrentRates(): Promise<FxRatePoint[]> {
  const cached = await safeGetJSON<FxRatePoint[]>(FX_KEYS.rates);
  if (cached && cached.length > 0) return cached;

  // Firestore first (authoritative).
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('system').doc('rates').collection('current').get();
      if (!snap.empty) {
        const points = snap.docs.map((d) => {
          const [base, quote] = d.id.split('_');
          return toRatePoint(base ?? '', quote ?? '', d.data());
        }).filter((p) => p.base && p.quote && p.rate > 0);
        if (points.length > 0) {
          await safeSetJSON(FX_KEYS.rates, points, RATES_CACHE_TTL_SECONDS);
          await safeSetJSON(FX_KEYS.ratesLastKnown, points, RATES_LAST_KNOWN_TTL_SECONDS);
          return points;
        }
      }
    }
  } catch {
    // fall through to the last-known-good snapshot
  }

  // Final fallback: the last board we successfully fetched. Stale by
  // definition — callers surface that via the existing `stale` flag.
  try {
    const lastKnown = await safeGetJSON<FxRatePoint[]>(FX_KEYS.ratesLastKnown);
    if (lastKnown && lastKnown.length > 0) return lastKnown;
  } catch {
    // nothing left to try
  }

  return [];
}

/** Persist engine output: Firestore first, then Redis cache. */
export async function writeRatePoints(points: FxRatePoint[]): Promise<void> {
  const nowIso = new Date().toISOString();

  try {
    const db = getAdminFirestore();
    if (db) {
      const batch = db.batch();
      for (const p of points) {
        batch.set(
          db.collection('system').doc('rates').collection('current').doc(PAIR(p.base, p.quote)),
          {
            base: p.base,
            quote: p.quote,
            rate: p.rate,
            source: p.source,
            fetchedAt: p.fetchedAt,
            expiresAt: p.expiresAt,
            isManualOverride: p.isManualOverride,
            updatedAt: nowIso,
          },
          { merge: true },
        );
      }
      batch.set(
        db.collection('system').doc('rates').collection('meta').doc('lastRefresh'),
        { at: nowIso, pairs: points.length, provider: points[0]?.source ?? 'unknown' },
        { merge: true },
      );
      await batch.commit();
    }
  } catch (err) {
    // Firestore is authoritative — log loudly.
    // eslint-disable-next-line no-console
    console.warn('[fx] Firestore rate write failed:', (err as Error)?.message);
  }

  await safeSetJSON(FX_KEYS.rates, points, RATES_CACHE_TTL_SECONDS);
  // Refresh the last-known-good snapshot so the outage fallback tracks the
  // newest successful engine run, not whatever it first ever cached.
  await safeSetJSON(FX_KEYS.ratesLastKnown, points, RATES_LAST_KNOWN_TTL_SECONDS);
  await safeSetJSON(FX_KEYS.lastRefresh, { at: nowIso, pairs: points.length }, 3600);
}

export async function loadLastRefresh(): Promise<{ at: string; pairs: number } | null> {
  const cached = await safeGetJSON<{ at: string; pairs: number }>(FX_KEYS.lastRefresh);
  if (cached) return cached;
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('system').doc('rates').collection('meta').doc('lastRefresh').get();
      if (snap.exists) {
        const d = snap.data()!;
        return { at: String(d.at), pairs: Number(d.pairs ?? 0) };
      }
    }
  } catch {
    return null;
  }
  return null;
}

// ── Margins ──────────────────────────────────────────────────────────────────

function toMargin(v: any): FxMargin {
  return {
    spreadPercent: Number(v.spreadPercent ?? v.spread_percent ?? 0),
    fixedFeeMinor: Number(v.fixedFeeMinor ?? v.fixed_fee_minor ?? 0),
    minQuoteMinor: v.minQuoteMinor ?? v.min_quote_minor ?? null,
    maxQuoteMinor: v.maxQuoteMinor ?? v.max_quote_minor ?? null,
  };
}

export async function loadMargin(base: string, quote: string): Promise<FxMargin> {
  const key = FX_KEYS.margin(base, quote);
  const cached = await safeGetJSON<FxMargin>(key);
  if (cached) return cached;

  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('system').doc('fx_margins').collection('pairs').doc(PAIR(base, quote)).get();
      if (snap.exists) {
        const margin = toMargin(snap.data());
        await safeSetJSON(key, margin, 300);
        return margin;
      }
      const global = await db.collection('system').doc('fx_margins').collection('pairs').doc('global').get();
      if (global.exists) {
        const margin = toMargin(global.data());
        await safeSetJSON(key, margin, 300);
        return margin;
      }
    }
  } catch {
    // fall through to zero margin
  }
  return { ...ZERO_MARGIN };
}

// ── Quote cache (idempotency) ────────────────────────────────────────────────

export async function cacheQuote(quote: SignedFxQuote, ttlSeconds: number): Promise<void> {
  await safeSetJSON(FX_KEYS.quote(quote.quoteId), quote, ttlSeconds);
}

/** Store the same quote under an alias key (e.g. an idempotency key). */
export async function cacheQuoteAs(alias: string, quote: SignedFxQuote, ttlSeconds: number): Promise<void> {
  await safeSetJSON(FX_KEYS.quote(alias), quote, ttlSeconds);
}

export async function loadCachedQuote(quoteIdOrKey: string): Promise<SignedFxQuote | null> {
  return safeGetJSON<SignedFxQuote>(FX_KEYS.quote(quoteIdOrKey));
}

// ── Admin writes (rate overrides + margins) ──────────────────────────────────

export interface ManualOverrideInput {
  base: string;
  quote: string;
  rate: number;
  reason?: string;
  actor: string;
}

/**
 * Publish a manual rate override. Overrides are immune to engine refreshes
 * (deviation guard + override skip) until replaced or cleared.
 */
export async function writeManualOverride(input: ManualOverrideInput): Promise<FxRatePoint> {
  const base = input.base.toUpperCase();
  const quote = input.quote.toUpperCase();
  if (!/^[A-Z]{3}$/.test(base) || !/^[A-Z]{3}$/.test(quote) || base === quote) {
    throw new Error('Invalid pair: expected two distinct ISO 4217 codes.');
  }
  if (!(input.rate > 0) || !Number.isFinite(input.rate)) throw new Error('Rate must be positive.');
  const nowIso = new Date().toISOString();
  const point: FxRatePoint = {
    base,
    quote,
    rate: input.rate,
    source: `manual:${input.actor}`,
    fetchedAt: nowIso,
    expiresAt: null,
    isManualOverride: true,
  };

  const db = getAdminFirestore();
  if (db) {
    await db.collection('system').doc('rates').collection('current').doc(`${base}_${quote}`).set(
      {
        base,
        quote,
        rate: input.rate,
        source: point.source,
        fetchedAt: nowIso,
        expiresAt: null,
        isManualOverride: true,
        overrideBy: input.actor,
        overrideReason: input.reason ?? null,
        updatedAt: nowIso,
      },
      { merge: true },
    );
  }
  // Bust the rates cache so the board + quotes pick the override up instantly.
  await safeSetJSON(FX_KEYS.rates, null as unknown as FxRatePoint[], 1);
  return point;
}

export interface MarginInput extends FxMargin {
  base: string | null;
  quote: string | null;
  actor: string;
}

/** Create/replace a margin row (pair-specific or global when base+quote null). */
export async function saveMargin(input: MarginInput): Promise<void> {
  if (!(input.spreadPercent >= 0) || input.spreadPercent > 100) throw new Error('spreadPercent must be 0–100.');
  if (!Number.isInteger(input.fixedFeeMinor) || input.fixedFeeMinor < 0) {
    throw new Error('fixedFeeMinor must be a non-negative integer.');
  }
  const nowIso = new Date().toISOString();
  const doc = {
    spreadPercent: input.spreadPercent,
    fixedFeeMinor: input.fixedFeeMinor,
    minQuoteMinor: input.minQuoteMinor,
    maxQuoteMinor: input.maxQuoteMinor,
    isActive: true,
    updatedBy: input.actor,
    updatedAt: nowIso,
  };
  const pairLabel = input.base && input.quote ? `${input.base}_${input.quote}` : 'global';

  const db = getAdminFirestore();
  if (db) {
    await db.collection('system').doc('fx_margins').collection('pairs').doc(pairLabel).set(doc, { merge: true });
  }
  await safeSetJSON(
    input.base && input.quote ? FX_KEYS.margin(input.base, input.quote) : 'fx:margin:global',
    toMargin(doc),
    1,
  );
}

// ── Admin reads ──────────────────────────────────────────────────────────────

export interface FxMarginView extends FxMargin {
  base: string | null;
  quote: string | null;
  updatedBy: string | null;
}

export async function loadMargins(): Promise<FxMarginView[]> {
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('system').doc('fx_margins').collection('pairs').get();
      return snap.docs.map((d) => {
        const [b, q] = d.id === 'global' ? [null, null] : d.id.split('_');
        return { ...toMargin(d.data()), base: b ?? null, quote: q ?? null, updatedBy: (d.data().updatedBy ?? null) as string | null };
      });
    }
  } catch {
    // fall through
  }
  return [{ ...ZERO_MARGIN, base: null, quote: null, updatedBy: null }];
}

export interface FxHistoryView {
  base: string;
  quote: string;
  oldRate: number | null;
  newRate: number;
  source: string;
  reason: string | null;
  changedBy: string;
  createdAt: string;
}

export async function loadRateHistory(limit = 50): Promise<FxHistoryView[]> {
  // Rate history requires an audit log collection; return empty until populated.
  return [];
}
