/**
 * EataLyft FX — Rate Engine (Phase 2)
 *
 * Refresh cycle (cron every 15 min via POST /api/fx/refresh):
 *   1. Single-flight guard (Redis/in-memory lock) — overlapping ticks collapse.
 *   2. Freshness short-circuit — skip when last refresh is within the interval.
 *   3. Provider chain — first ready adapter wins; ECB market data, BEAC peg
 *      fallback so XAF/XOF pricing never goes dark.
 *   4. EUR-pivot cross rates for every active currency (pivot↔C, C↔XAF, C↔XOF).
 *   5. Guards — manual overrides are never overwritten; provider moves beyond
 *      the deviation threshold are rejected (not published).
 *   6. Persist — Firestore first, Supabase mirror, Redis cache (see store.ts).
 *
 * BEAC pegs (EUR–XAF/XOF 655.957, XAF–XOF 1) are seeded as manual overrides
 * and therefore immune to market updates by construction.
 */
import { logger } from '@/lib/server-logger';
import { withLock, LockAcquisitionError } from '@/lib/redis/helpers';
import { firstReadyFxProvider, getFxProvider } from './providers/registry';
import {
  FX_KEYS,
  loadCurrentRates,
  loadFxCatalog,
  loadFxConfig,
  loadLastRefresh,
  writeRatePoints,
} from './store';
import { safeSetJSON } from '@/lib/redis/helpers';
import type { FxPivotRates, FxRatePoint, RefreshSummary } from './types';

export interface RefreshOptions {
  /** Bypass the freshness short-circuit. */
  force?: boolean;
  /** Pin a provider (e.g. 'beac_peg' for a peg-only refresh). */
  providerId?: string;
  /** Actor label recorded in logs (cron, admin uid, …). */
  actor?: string;
}

function crossRate(pivotRates: Record<string, number>, base: string, quote: string): number | null {
  const perPivotBase = pivotRates[base];
  const perPivotQuote = pivotRates[quote];
  if (!perPivotBase || !perPivotQuote || perPivotBase <= 0 || perPivotQuote <= 0) return null;
  return perPivotQuote / perPivotBase;
}

function pairKey(base: string, quote: string): string {
  return `${base}-${quote}`;
}

export async function refreshRates(opts: RefreshOptions = {}): Promise<RefreshSummary> {
  const started = Date.now();
  const config = await loadFxConfig();
  const actor = opts.actor ?? 'rate-engine';

  // Freshness short-circuit (unless forced).
  if (!opts.force) {
    const last = await loadLastRefresh();
    if (last) {
      const ageSec = (Date.now() - new Date(last.at).getTime()) / 1000;
      if (ageSec < config.refreshIntervalSeconds) {
        return {
          provider: 'none',
          fetchedAt: last.at,
          skippedAsFresh: true,
          pairsWritten: 0,
          pairsSkippedOverride: 0,
          pairsRejectedDeviation: [],
          durationMs: Date.now() - started,
        };
      }
    }
  }

  try {
    return await withLock(
      FX_KEYS.lockRefresh,
      120_000,
      () => runRefreshCycle(config, opts, actor, started),
      { maxRetries: 0 },
    );
  } catch (err) {
    if (err instanceof LockAcquisitionError) {
      logger.warn('[fx] Refresh already in flight — collapsing tick', { route: '/api/fx/refresh' });
      const last = await loadLastRefresh();
      return {
        provider: 'none',
        fetchedAt: last?.at ?? new Date(0).toISOString(),
        skippedAsFresh: true,
        pairsWritten: 0,
        pairsSkippedOverride: 0,
        pairsRejectedDeviation: [],
        durationMs: Date.now() - started,
      };
    }
    throw err;
  }
}

async function runRefreshCycle(
  config: Awaited<ReturnType<typeof loadFxConfig>>,
  opts: RefreshOptions,
  actor: string,
  started: number,
): Promise<RefreshSummary> {
  // ── Resolve provider ──
  const pinned = opts.providerId ? getFxProvider(opts.providerId) : undefined;
  if (opts.providerId && !pinned) throw new Error(`Unknown FX provider: ${opts.providerId}`);
  const provider = pinned && safeReady(pinned) ? pinned : firstReadyFxProvider();
  if (!provider) throw new Error('No FX provider ready (all adapters disabled?)');

  // ── Fetch pivot rates with fallback chain ──
  let pivot: FxPivotRates | null = null;
  let usedProvider = provider;
  const chain = [provider, getFxProvider('beac_peg')].filter(Boolean) as typeof provider[];
  let lastErr: unknown = null;
  for (const candidate of chain) {
    try {
      pivot = await candidate.fetchPivotRates(config.pivot);
      usedProvider = candidate;
      break;
    } catch (err) {
      lastErr = err;
      logger.warn('[fx] Provider fetch failed, trying next', {
        route: '/api/fx/refresh',
        extra: { provider: candidate.id, err: (err as Error)?.message },
      });
    }
  }
  if (!pivot) throw new Error(`All FX providers failed: ${(lastErr as Error)?.message ?? 'unknown'}`);

  // ── Build target pairs ──
  const catalog = await loadFxCatalog();
  const active = [...catalog.values()].filter((c) => c.isActive).map((c) => c.code);
  // Engine must at least know the pivot + settlement currencies.
  for (const must of [config.pivot, 'XAF', 'XOF']) if (!active.includes(must)) active.push(must);

  const wanted = new Set<string>();
  const want = (b: string, q: string) => {
    if (b !== q) wanted.add(pairKey(b, q));
  };
  for (const code of active) {
    want(config.pivot, code);
    want(code, config.pivot);
    want(code, 'XAF');
    want('XAF', code);
    want(code, 'XOF');
    want('XOF', code);
  }

  // ── Guards + materialization ──
  const current = await loadCurrentRates();
  const currentByPair = new Map(current.map((p) => [pairKey(p.base, p.quote), p]));
  const threshold = config.deviationThresholdPct / 100;

  const points: FxRatePoint[] = [];
  let skippedOverride = 0;
  const rejected: string[] = [];

  for (const key of wanted) {
    const [base, quote] = key.split('-');
    const existing = currentByPair.get(key);
    if (existing?.isManualOverride) {
      skippedOverride++;
      continue; // BEAC pegs + admin overrides are sacred.
    }
    const rate = crossRate(pivot.rates, base, quote);
    if (rate === null || !Number.isFinite(rate) || rate <= 0) continue;
    if (existing && existing.rate > 0) {
      const drift = Math.abs(rate - existing.rate) / existing.rate;
      if (drift > threshold) {
        rejected.push(key);
        logger.warn('[fx] Deviation guard rejected pair', {
          route: '/api/fx/refresh',
          extra: { pair: key, oldRate: existing.rate, newRate: rate, driftPct: drift * 100, actor },
        });
        // Feed the Security console (best-effort, never fails the cycle).
        try {
          const { getAdminFirestore } = await import('@/lib/firebase-admin');
          const db = getAdminFirestore();
          if (db) {
            await db.collection('fraud_alerts').add({
              title: `FX deviation guard: ${key}`,
              detail: `Provider ${usedProvider.id} moved ${key} ${existing.rate} → ${rate} (${(drift * 100).toFixed(2)}% vs ${(threshold * 100).toFixed(2)}% limit). Pair NOT published.`,
              severity: drift > threshold * 3 ? 'high' : 'medium',
              status: 'open',
              source: `fx-engine:${usedProvider.id}`,
              pair: key,
              oldRate: existing.rate,
              newRate: rate,
              createdAt: new Date(),
              updatedAt: new Date(),
            });
          }
        } catch {
          // fraud feed is advisory only
        }
        continue;
      }
    }
    points.push({
      base,
      quote,
      rate,
      source: `provider:${usedProvider.id}`,
      fetchedAt: pivot.fetchedAt,
      expiresAt: null,
      isManualOverride: false,
    });
  }

  if (points.length > 0) await writeRatePoints(points);
  await safeSetJSON(FX_KEYS.lastRefresh, { at: pivot.fetchedAt, pairs: points.length }, 3600);

  logger.info('[fx] Refresh cycle complete', {
    route: '/api/fx/refresh',
    extra: {
      actor,
      provider: usedProvider.id,
      written: points.length,
      skippedOverride,
      rejected: rejected.length,
    },
  });

  return {
    provider: usedProvider.id,
    fetchedAt: pivot.fetchedAt,
    skippedAsFresh: false,
    pairsWritten: points.length,
    pairsSkippedOverride: skippedOverride,
    pairsRejectedDeviation: rejected,
    durationMs: Date.now() - started,
  };
}

function safeReady(p: { ready: () => boolean }): boolean {
  try {
    return p.ready();
  } catch {
    return false;
  }
}
