/**
 * EataLyft FX — Store Layer (Phase 2)
 *
 * Read/write seam for all FX data. Firestore is authoritative (per
 * ARCHITECTURE.md §3 — Supabase is the payments-sync mirror); Supabase
 * `exchange_rates` / `fx_margins` / `currencies` / `app_settings` are the
 * SQL analytics mirror. Every helper degrades gracefully when a backend
 * is unconfigured: Firestore → Supabase → Redis cache → hardcoded default.
 *
 * Server-only — imports firebase-admin and the service-role client.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import { supabaseAdmin } from '@/lib/supabase/admin';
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
   * Firestore/Supabase still serves the last board we successfully fetched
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

// ── Engine config (Supabase app_settings fx_* → defaults) ────────────────────

function toNumber(value: unknown, fallback: number): number {
  const n = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(n) ? (n as number) : fallback;
}

export async function loadFxConfig(): Promise<FxEngineConfig> {
  const cached = await safeGetJSON<FxEngineConfig>(FX_KEYS.config);
  if (cached) return { ...DEFAULT_FX_CONFIG, ...cached };
  let raw: Record<string, unknown> = {};
  try {
    const { data } = await supabaseAdmin.from('app_settings').select('key, value').in('key', [
      'fx_pivot_currency',
      'fx_refresh_interval_seconds',
      'fx_stale_after_seconds',
      'fx_deviation_threshold_percent',
      'fx_quote_ttl_seconds',
      'fx_major_pairs',
    ]);
    for (const row of (data ?? []) as Array<{ key: string; value: unknown }>) raw[row.key] = row.value;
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
    const { data } = await supabaseAdmin
      .from('currencies')
      .select('code, decimal_places, is_active')
      .eq('is_active', true);
    list = ((data ?? []) as Array<{ code: string; decimal_places: number; is_active: boolean }>).map((r) => ({
      code: r.code,
      decimalPlaces: r.decimal_places ?? 2,
      isActive: r.is_active !== false,
    }));
  } catch {
    // fall through to Firestore
  }

  if (list.length === 0) {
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
    const { data } = await supabaseAdmin
      .from('currencies')
      .select('code, name, symbol, icon, decimal_places, is_active, is_selectable_by_users, display_order')
      .eq('is_active', true)
      .order('display_order', { ascending: true });
    const rows = (data ?? []) as any[];
    if (rows.length > 0) {
      const list: FxCurrencyDisplay[] = rows.map((r) => ({
        code: r.code,
        name: r.name ?? r.code,
        symbol: r.symbol ?? r.code,
        icon: r.icon ?? '💱',
        decimalPlaces: r.decimal_places ?? 2,
        isActive: true,
        isSelectable: r.is_selectable_by_users !== false,
      }));
      await safeSetJSON(`${FX_KEYS.catalog}:display`, list, 600);
      return list;
    }
  } catch {
    // fall through to seeded fallback
  }
  return FALLBACK_DISPLAY;
}

// ── Current rates ─────────────────────────────────────────────────────────────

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
 *   3. Supabase `exchange_rates` mirror
 *   4. Redis last-known-good snapshot (7 days)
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
    // fall through to Supabase mirror
  }

  try {
    const { data } = await supabaseAdmin
      .from('exchange_rates')
      .select('base_code, quote_code, rate, source, fetched_at, expires_at, is_manual_override');
    const points = ((data ?? []) as any[]).map((r) =>
      toRatePoint(r.base_code, r.quote_code, {
        rate: Number(r.rate),
        source: r.source,
        fetchedAt: r.fetched_at,
        expiresAt: r.expires_at,
        isManualOverride: r.is_manual_override,
      }),
    ).filter((p) => p.rate > 0);
    if (points.length > 0) {
      await safeSetJSON(FX_KEYS.rates, points, RATES_CACHE_TTL_SECONDS);
      await safeSetJSON(FX_KEYS.ratesLastKnown, points, RATES_LAST_KNOWN_TTL_SECONDS);
    }
    return points;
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

/** Persist engine output: Firestore first, Supabase mirror, then Redis cache. */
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
    // Firestore is authoritative — log loudly but still mirror to Supabase.
    // eslint-disable-next-line no-console
    console.warn('[fx] Firestore rate write failed (continuing to Supabase mirror):', (err as Error)?.message);
  }

  try {
    const rows = points.map((p) => ({
      base_code: p.base,
      quote_code: p.quote,
      rate: p.rate,
      source: p.source,
      fetched_at: p.fetchedAt,
      is_manual_override: p.isManualOverride,
      override_by: null,
      expires_at: p.expiresAt,
      updated_at: nowIso,
    }));
    const { error } = await supabaseAdmin
      .from('exchange_rates')
      .upsert(rows, { onConflict: 'base_code,quote_code' });
    if (error) throw new Error(error.message);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[fx] Supabase rate mirror failed:', (err as Error)?.message);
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

// ── Margins ───────────────────────────────────────────────────────────────────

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

  // Pair-specific → global default (Supabase mirror first, cheap indexed read).
  try {
    const { data } = await supabaseAdmin
      .from('fx_margins')
      .select('base_code, quote_code, spread_percent, fixed_fee_minor, min_quote_minor, max_quote_minor')
      .eq('is_active', true)
      .or(`and(base_code.eq.${base},quote_code.eq.${quote}),and(base_code.is.null,quote_code.is.null)`);
    const rows = (data ?? []) as any[];
    const pair = rows.find((r: any) => r.base_code === base && r.quote_code === quote);
    const margin = toMargin(pair ?? rows[0] ?? ZERO_MARGIN);
    await safeSetJSON(key, margin, 300);
    return margin;
  } catch {
    // fall through
  }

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

// ── Quote cache (idempotency) ─────────────────────────────────────────────────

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
 * (deviation guard + override skip) until replaced or cleared. The audit
 * trigger records actor/reason via row fields (service-role writes cannot
 * carry per-request set_config through supabase-js, so attribution travels
 * in `source`/`override_by`).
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
  try {
    const { error } = await supabaseAdmin.from('exchange_rates').upsert(
      {
        base_code: base,
        quote_code: quote,
        rate: input.rate,
        source: point.source,
        fetched_at: nowIso,
        is_manual_override: true,
        override_by: input.actor,
        expires_at: null,
        updated_at: nowIso,
      },
      { onConflict: 'base_code,quote_code' },
    );
    if (error) throw new Error(error.message);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[fx] Override Supabase mirror failed:', (err as Error)?.message);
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
  try {
    // NOTE: no ON CONFLICT here — uq_fx_margins_pair is an expression index on
    // COALESCE(base,''), COALESCE(quote,'') which cannot serve as a plain
    // (base_code, quote_code) conflict arbiter. Select-then-write instead.
    let query = supabaseAdmin.from('fx_margins').select('id').eq('is_active', true).limit(1);
    query = input.base && input.quote
      ? query.eq('base_code', input.base).eq('quote_code', input.quote)
      : query.is('base_code', null).is('quote_code', null);
    const { data: existing } = await query.maybeSingle();
    const row = {
      base_code: input.base,
      quote_code: input.quote,
      spread_percent: input.spreadPercent,
      fixed_fee_minor: input.fixedFeeMinor,
      min_quote_minor: input.minQuoteMinor,
      max_quote_minor: input.maxQuoteMinor,
      is_active: true,
      updated_by: input.actor,
      updated_at: nowIso,
    };
    const existingId = (existing as { id: string } | null)?.id;
    const { error } = existingId
      ? await supabaseAdmin.from('fx_margins').update(row).eq('id', existingId)
      : await supabaseAdmin.from('fx_margins').insert(row);
    if (error) throw new Error(error.message);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[fx] Margin Supabase mirror failed:', (err as Error)?.message);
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
    const { data } = await supabaseAdmin
      .from('fx_margins')
      .select('base_code, quote_code, spread_percent, fixed_fee_minor, min_quote_minor, max_quote_minor, is_active, updated_by')
      .eq('is_active', true)
      .order('base_code', { ascending: true });
    const rows = (data ?? []) as any[];
    if (rows.length > 0) {
      return rows.map((r) => ({
        ...toMargin(r),
        base: r.base_code ?? null,
        quote: r.quote_code ?? null,
        updatedBy: r.updated_by ?? null,
      }));
    }
  } catch {
    // fall through to Firestore
  }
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
  try {
    const { data } = await supabaseAdmin
      .from('exchange_rate_history')
      .select('base_code, quote_code, old_rate, new_rate, source, reason, changed_by, created_at')
      .order('created_at', { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 200));
    return ((data ?? []) as any[]).map((r) => ({
      base: r.base_code,
      quote: r.quote_code,
      oldRate: r.old_rate === null ? null : Number(r.old_rate),
      newRate: Number(r.new_rate),
      source: r.source,
      reason: r.reason,
      changedBy: r.changed_by,
      createdAt: r.created_at,
    }));
  } catch {
    return [];
  }
}
