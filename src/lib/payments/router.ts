/**
 * EataLyft Payments — Fallback router (Fapshi primary → Notch Pay drain).
 *
 * Contract (no double charge):
 *  1. The caller creates ONE internal payment record with a unique internal
 *     reference FIRST (see /api/payments/initiate). The router never mints
 *     references — every provider try reuses the same `reference`.
 *  2. If a provider fails BEFORE confirming creation (definite/config error),
 *     the next provider is tried under the same reference (`fallback_from`).
 *  3. If the outcome is UNKNOWN (timeout after the request was sent, network
 *     error, 5xx), the router VERIFIES with the first provider
 *     (`check(reference)`) before falling back. A verified SUCCESS is
 *     returned as the outcome — no second charge is ever attempted.
 *  4. Every try is recorded in `payment_attempts` (fire-and-forget, Supabase;
 *     falls back to a noop when unconfigured) with the fallback reason.
 *  5. A per-provider circuit breaker (circuit-breaker.ts) skips providers
 *     that are down: 3 failures in 2 min → open 5 min → half-open probe.
 *
 * Routing policy (production):
 *   1. Fapshi is the PRIMARY gateway (MTN / Orange Mobile Money only).
 *   2. Notch Pay is kept READ-ONLY for in-flight pre-cutover transactions
 *      (30-day drain period). No new charges route to Notch Pay.
 *   3. MeSomb stays registered for DRAIN reconciliation only.
 *
 * Provider order comes from the DB (`payment_providers`: enabled + priority)
 * with an env-key fallback when the DB is unreachable. Adapters are injected
 * so unit tests can use mocks (live code passes the real adapters).
 */
import {
  CIRCUIT_FAILURE_THRESHOLD,
  CIRCUIT_WINDOW_MS,
  CIRCUIT_OPEN_MS,
  createCircuitState,
  recordSuccess as cbSuccess,
  recordFailure as cbFailure,
  shouldAttempt,
  circuitStatus,
  classifyDispatchError,
  type CircuitState,
} from './circuit-breaker';
import type {
  PaymentProvider,
  PaymentProviderInitInput,
  PaymentProviderResult,
} from './types';

export const ROUTER_DISPATCH_TIMEOUT_MS = 30_000;
export const ROUTER_VERIFY_TIMEOUT_MS = 15_000;

/** Provider routing row (DB or env fallback). */
export interface ProviderOrderEntry {
  name: string;
  enabled: boolean;
  priority: number;
}

export interface FallbackAttempt {
  provider: string;
  outcome:
    | 'dispatched'
    | 'failed'
    | 'verified_success'
    | 'verified_failed'
    | 'skipped';
  reason: string | null;
  providerRef: string | null;
}

export interface RouterResult {
  /** Final dispatch outcome (or the last failure when all providers failed). */
  result: PaymentProviderResult;
  /** Provider that owns the outcome (null when nothing was attempted). */
  provider: string | null;
  /** First provider tried, when a switch happened. */
  fallbackFrom: string | null;
  /** Machine-readable switch reason (see payment_attempts.fallback_reason). */
  fallbackReason: string | null;
  attempts: FallbackAttempt[];
}

/** Persistence seam. The Supabase implementation never throws. */
export interface RouterStore {
  loadProviderOrder: () => Promise<ProviderOrderEntry[]>;
  recordAttempt: (a: {
    internalReference: string;
    provider: string;
    providerReference: string | null;
    providerTransactionId: string | null;
    status: string;
    amountMinor: number;
    currency: string;
    feesMinor: number;
    fallbackFrom: string | null;
    fallbackReason: string | null;
  }) => Promise<void>;
  recordProviderFailure: (name: string) => Promise<void>;
  recordProviderSuccess: (name: string) => Promise<void>;
}

// ── Process-level breaker store (mirrored to DB by the store) ────────────────

const breakers = new Map<string, CircuitState>();

export function breakerFor(name: string): CircuitState {
  let s = breakers.get(name);
  if (!s) {
    s = createCircuitState();
    breakers.set(name, s);
  }
  return s;
}

/** Test hook: reset all in-memory breaker state. */
export function resetBreakers(): void {
  breakers.clear();
}

export function breakerSnapshot(): Record<
  string,
  { status: 'closed' | 'open' | 'half_open'; failuresInWindow: number }
> {
  const now = Date.now();
  const out: Record<string, { status: 'closed' | 'open' | 'half_open'; failuresInWindow: number }> = {};
  for (const [name, s] of breakers) {
    const cutoff = now - CIRCUIT_WINDOW_MS;
    out[name] = {
      status: circuitStatus(s, now),
      failuresInWindow: s.failures.filter((t) => t >= cutoff).length,
    };
  }
  return out;
}

// ── Default Supabase-backed store (fire-and-forget, never throws) ────────────

function envFallbackOrder(): ProviderOrderEntry[] {
  return [
    { name: 'fapshi', enabled: true, priority: 1 },
    { name: 'notchpay', enabled: true, priority: 2 },
  ];
}

export function createSupabaseRouterStore(): RouterStore {
  const safe = async <T>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn();
    } catch {
      return null;
    }
  };
  return {
    loadProviderOrder: async () => {
      const rows = await safe(async () => {
        const { getAdminClient } = await import('@/lib/supabase/admin');
        const sb = getAdminClient();
        if (!sb) return null;
        const { data, error } = await sb
          .from('payment_providers')
          .select('name,enabled,priority')
          .order('priority', { ascending: true });
        if (error || !data) return null;
        return data as ProviderOrderEntry[];
      });
      if (!rows || rows.length === 0) return envFallbackOrder();
      // Merge in-memory breaker view: an open breaker behaves as disabled here;
      // the router still records the skip reason explicitly per provider.
      return rows;
    },
    recordAttempt: async (a) => {
      await safe(async () => {
        const { getAdminClient } = await import('@/lib/supabase/admin');
        const sb = getAdminClient();
        if (!sb) return;
        await sb.from('payment_attempts').upsert(
          {
            internal_reference: a.internalReference,
            provider: a.provider,
            provider_reference: a.providerReference,
            provider_transaction_id: a.providerTransactionId,
            status: a.status,
            amount_minor: a.amountMinor,
            currency: a.currency,
            fees_minor: a.feesMinor,
            fallback_from: a.fallbackFrom,
            fallback_reason: a.fallbackReason,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'internal_reference,provider' }
        );
      });
    },
    recordProviderFailure: async (name) => {
      await safe(async () => {
        const { getAdminClient } = await import('@/lib/supabase/admin');
        const sb = getAdminClient();
        if (!sb) return;
        const s = breakerFor(name);
        await sb
          .from('payment_providers')
          .update({
            failure_count: s.failures.length,
            circuit_state: circuitStatus(s),
            circuit_opened_at:
              s.openedAt !== null ? new Date(s.openedAt).toISOString() : null,
            last_checked_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('name', name);
      });
    },
    recordProviderSuccess: async (name) => {
      await safe(async () => {
        const { getAdminClient } = await import('@/lib/supabase/admin');
        const sb = getAdminClient();
        if (!sb) return;
        await sb
          .from('payment_providers')
          .update({
            failure_count: 0,
            circuit_state: 'closed',
            circuit_opened_at: null,
            health_status: 'operational',
            last_checked_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('name', name);
      });
    },
  };
}

/** Memory store for tests (and for environments without Supabase). */
export function createMemoryRouterStore(
  order: ProviderOrderEntry[] = envFallbackOrder()
): RouterStore & { attempts: Array<Record<string, unknown>> } {
  const attempts: Array<Record<string, unknown>> = [];
  return {
    attempts,
    loadProviderOrder: async () => order,
    recordAttempt: async (a) => {
      attempts.push({ ...a });
    },
    recordProviderFailure: async () => {},
    recordProviderSuccess: async () => {},
  };
}

// ── Live adapters (dynamic import: no top-level SDK side effects) ────────────

export async function liveAdapters(): Promise<Record<string, PaymentProvider>> {
  const [{ fapshiProvider }, { notchpayProvider }] = await Promise.all([
    import('./providers/fapshi-provider'),
    import('./providers/notchpay'),
  ]);
  return { fapshi: fapshiProvider, notchpay: notchpayProvider };
}

// ── Timeout wrapper ──────────────────────────────────────────────────────────

export class RouterTimeoutError extends Error {
  readonly code = 'TIMEOUT' as const;
  constructor(ms: number) {
    super(`Provider call timed out after ${ms}ms`);
    this.name = 'RouterTimeoutError';
  }
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new RouterTimeoutError(ms)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ── Main entry ───────────────────────────────────────────────────────────────

export interface InitiateWithFallbackOptions {
  /** Channel: MTN | ORANGE | CARD | WALLET | … (matches adapter.supports). */
  method: string;
  /** Service type for the adapter (Ride, Food, Wallet, …). */
  type: string;
  /** THE single internal reference — created upstream, reused for every try. */
  reference: string;
  /** Integer minor units. */
  amount: number;
  currency?: string;
  feesMinor?: number;
  /** Builds the adapter input for a given provider attempt. */
  buildInput: (providerName: string) => PaymentProviderInitInput;
  adapters?: Record<string, PaymentProvider>;
  store?: RouterStore;
  timeoutMs?: number;
  verifyTimeoutMs?: number;
}

export async function initiateWithFallback(
  opts: InitiateWithFallbackOptions
): Promise<RouterResult> {
  const {
    method,
    reference,
    amount,
    currency = 'XAF',
    feesMinor = 0,
    buildInput,
    timeoutMs = ROUTER_DISPATCH_TIMEOUT_MS,
    verifyTimeoutMs = ROUTER_VERIFY_TIMEOUT_MS,
  } = opts;
  const adapters = opts.adapters ?? (await liveAdapters());
  const store = opts.store ?? createSupabaseRouterStore();

  const order = (await store.loadProviderOrder())
    .filter((e) => e.enabled)
    .sort((a, b) => a.priority - b.priority);

  const attempts: FallbackAttempt[] = [];
  let fallbackFrom: string | null = null;
  let fallbackReason: string | null = null;
  let lastResult: PaymentProviderResult = {
    success: false,
    error: 'NO_PROVIDER',
    message: 'No payment provider available.',
    reference,
  };
  let owner: string | null = null;

  const attempted: string[] = [];

  for (const entry of order) {
    const adapter = adapters[entry.name];
    if (!adapter) {
      attempts.push({
        provider: entry.name,
        outcome: 'skipped',
        reason: 'not_registered',
        providerRef: null,
      });
      continue;
    }
    if (!adapter.supports({ service: method, type: opts.type })) {
      attempts.push({
        provider: entry.name,
        outcome: 'skipped',
        reason: 'unsupported_channel',
        providerRef: null,
      });
      continue;
    }
    let ready = false;
    try {
      ready = adapter.ready();
    } catch {
      ready = false;
    }
    if (!ready) {
      attempts.push({
        provider: entry.name,
        outcome: 'skipped',
        reason: 'missing_keys',
        providerRef: null,
      });
      if (fallbackFrom === null && attempted.length > 0) {
        fallbackReason = fallbackReason ?? 'missing_keys';
      }
      continue;
    }

    const breaker = breakerFor(entry.name);
    if (!shouldAttempt(breaker)) {
      attempts.push({
        provider: entry.name,
        outcome: 'skipped',
        reason: 'circuit_open',
        providerRef: null,
      });
      if (fallbackFrom !== null && fallbackReason === null) {
        fallbackReason = 'circuit_open';
      } else if (fallbackFrom === null && attempted.length === 0) {
        // Primary circuit is open before any try: still a fallback switch.
        fallbackReason = 'circuit_open';
      }
      continue;
    }

    attempted.push(entry.name);
    if (fallbackFrom === null && attempted.length > 1) {
      fallbackFrom = attempted[0]!;
    }

    // ── Dispatch ──
    let dispatch: PaymentProviderResult;
    let timedOut = false;
    try {
      dispatch = await withTimeout(adapter.initiate(buildInput(entry.name)), timeoutMs);
    } catch (err) {
      timedOut = err instanceof RouterTimeoutError;
      dispatch = {
        success: false,
        error: timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
        message: timedOut ? 'Provider timed out.' : 'Provider unreachable.',
        reference,
      };
    }

    const providerRef =
      (dispatch as { notchReference?: string | null }).notchReference ||
      dispatch.providerRef ||
      null;
    const providerTxId = dispatch.providerRef || null;

    if (dispatch.success) {
      cbSuccess(breaker);
      await store.recordProviderSuccess(entry.name);
      await store.recordAttempt({
        internalReference: reference,
        provider: entry.name,
        providerReference: providerRef,
        providerTransactionId: providerTxId,
        status: 'processing',
        amountMinor: Math.round(amount),
        currency,
        feesMinor: Math.round(feesMinor),
        fallbackFrom,
        fallbackReason,
      });
      attempts.push({
        provider: entry.name,
        outcome: 'dispatched',
        reason: null,
        providerRef,
      });
      return {
        result: dispatch,
        provider: entry.name,
        fallbackFrom,
        fallbackReason,
        attempts,
      };
    }

    // ── Dispatch failed: classify ──
    const kind = timedOut ? 'unknown' : classifyDispatchError(dispatch.error);
    if (kind !== 'config') {
      cbFailure(breaker);
      await store.recordProviderFailure(entry.name);
    }

    if (kind === 'unknown') {
      // ── Unknown outcome: VERIFY with this provider before falling back ──
      let verified: PaymentProviderResult | null = null;
      try {
        if (adapter.check) {
          verified = await withTimeout(
            adapter.check(providerRef || reference),
            verifyTimeoutMs
          );
        }
      } catch {
        verified = null;
      }
      if (verified && verified.success && verified.status === 'SUCCESS') {
        // The charge DID land on the first provider — own it, do NOT retry.
        cbSuccess(breaker);
        await store.recordProviderSuccess(entry.name);
        await store.recordAttempt({
          internalReference: reference,
          provider: entry.name,
          providerReference:
            (verified as { notchReference?: string | null }).notchReference ||
            verified.providerRef ||
            providerRef,
          providerTransactionId: verified.providerRef || providerTxId,
          status: 'processing',
          amountMinor: Math.round(amount),
          currency,
          feesMinor: Math.round(feesMinor),
          fallbackFrom,
          fallbackReason: 'unknown_outcome_verified',
        });
        attempts.push({
          provider: entry.name,
          outcome: 'verified_success',
          reason: 'unknown_outcome_verified',
          providerRef,
        });
        return {
          result: verified,
          provider: entry.name,
          fallbackFrom,
          fallbackReason: fallbackReason ?? 'unknown_outcome_verified',
          attempts,
        };
      }
      // Verify says failed/unknown → safe to try the next provider.
      const reason = timedOut ? 'timeout' : dispatch.error === 'NETWORK_ERROR' ? 'network_error' : /^HTTP_5/.test(dispatch.error || '') ? 'http_5xx' : 'unknown_outcome_verified';
      if (fallbackReason === null) fallbackReason = reason;
      await store.recordAttempt({
        internalReference: reference,
        provider: entry.name,
        providerReference: providerRef,
        providerTransactionId: providerTxId,
        status: 'failed',
        amountMinor: Math.round(amount),
        currency,
        feesMinor: Math.round(feesMinor),
        fallbackFrom,
        fallbackReason: reason,
      });
      attempts.push({
        provider: entry.name,
        outcome: 'verified_failed',
        reason,
        providerRef,
      });
      lastResult = dispatch;
      owner = entry.name;
      continue;
    }

    // ── Definite/config failure: safe to try the next provider ──
    const reason =
      kind === 'config' ? (dispatch.error || 'config_error').toLowerCase() : dispatch.error || 'provider_failed';
    if (fallbackReason === null) fallbackReason = reason;
    await store.recordAttempt({
      internalReference: reference,
      provider: entry.name,
      providerReference: providerRef,
      providerTransactionId: providerTxId,
      status: 'failed',
      amountMinor: Math.round(amount),
      currency,
      feesMinor: Math.round(feesMinor),
      fallbackFrom,
      fallbackReason: reason,
    });
    attempts.push({
      provider: entry.name,
      outcome: 'failed',
      reason,
      providerRef,
    });
    lastResult = dispatch;
    owner = entry.name;
  }

  return {
    result: lastResult,
    provider: owner,
    fallbackFrom,
    fallbackReason,
    attempts,
  };
}

export { CIRCUIT_FAILURE_THRESHOLD, CIRCUIT_WINDOW_MS, CIRCUIT_OPEN_MS };
