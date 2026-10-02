/**
 * EataLyft Payments — Circuit breaker (Notch Pay primary → MeSomb fallback).
 *
 * Policy (matches the platform spec):
 *   - 3 dispatch failures inside a rolling 2-minute window OPEN the breaker.
 *   - An open breaker stays open for 5 minutes (no traffic to that provider).
 *   - After the cooldown the breaker goes HALF-OPEN: exactly one probe is
 *     allowed. Probe success CLOSES it; probe failure re-OPENS it for 5 min.
 *
 * This module is dependency-free (no Supabase/Firebase imports) so it can be
 * unit-tested in isolation. The router (`router.ts`) owns a process-level
 * store of these states and mirrors counts to the `payment_providers` table
 * (failure_count / circuit_state / circuit_opened_at) fire-and-forget.
 */

export const CIRCUIT_FAILURE_THRESHOLD = 3;
export const CIRCUIT_WINDOW_MS = 120_000; // 2 minutes
export const CIRCUIT_OPEN_MS = 300_000; // 5 minutes

export type CircuitStatus = 'closed' | 'open' | 'half_open';

export interface CircuitState {
  /** Epoch-ms timestamps of recent failures (pruned to the rolling window). */
  failures: number[];
  /** Epoch-ms when the breaker opened; null when closed. */
  openedAt: number | null;
}

export function createCircuitState(): CircuitState {
  return { failures: [], openedAt: null };
}

function prune(s: CircuitState, now: number): void {
  const cutoff = now - CIRCUIT_WINDOW_MS;
  while (s.failures.length > 0 && s.failures[0]! < cutoff) s.failures.shift();
}

/** Current status for a breaker at `now`. Pure — no mutation. */
export function circuitStatus(s: CircuitState, now: number = Date.now()): CircuitStatus {
  if (s.openedAt === null) return 'closed';
  return now - s.openedAt >= CIRCUIT_OPEN_MS ? 'half_open' : 'open';
}

/**
 * True when a dispatch attempt may proceed. Closed → yes. Open → no.
 * Half-open → yes (single probe; the caller must report the outcome via
 * recordSuccess/recordFailure so the breaker can close or re-open).
 */
export function shouldAttempt(s: CircuitState, now: number = Date.now()): boolean {
  return circuitStatus(s, now) !== 'open';
}

/**
 * Record a successful dispatch. Clears the failure window and closes the
 * breaker (including a half-open probe that succeeded).
 */
export function recordSuccess(s: CircuitState): void {
  s.failures = [];
  s.openedAt = null;
}

/**
 * Record a failed dispatch. Returns the resulting status. Opens the breaker
 * when the threshold is reached inside the rolling window; re-opens a
 * half-open breaker whose probe just failed.
 */
export function recordFailure(
  s: CircuitState,
  now: number = Date.now()
): CircuitStatus {
  const was = circuitStatus(s, now);
  prune(s, now);
  if (was === 'half_open') {
    // Failed probe → straight back to open for a full cooldown.
    s.failures = [now];
    s.openedAt = now;
    return 'open';
  }
  s.failures.push(now);
  prune(s, now);
  if (s.failures.length >= CIRCUIT_FAILURE_THRESHOLD) {
    if (s.openedAt === null) s.openedAt = now;
    return 'open';
  }
  return 'closed';
}

/** Outcome classification for a dispatch error code. */
export type FailureKind = 'config' | 'definite' | 'unknown';

/**
 * Classify a provider dispatch error:
 * - `config`   — caller/caller-config problem (bad phone, unsupported channel,
 *                KYC). Never counts toward the breaker; router still tries next.
 * - `definite` — provider answered with a final rejection (no charge made).
 *                Safe to fall back immediately; counts toward the breaker.
 * - `unknown`  — transport/timeout/5xx: the charge MAY have been created.
 *                The router MUST verify with this provider before falling back
 *                (no double charge). Counts toward the breaker.
 */
export function classifyDispatchError(code: string | null | undefined): FailureKind {
  const c = (code || '').toUpperCase().trim();
  if (!c) return 'unknown';
  const config = new Set([
    'UNSUPPORTED_SERVICE',
    'UNSUPPORTED_METHOD',
    'INVALID_PHONE',
    'INVALID_AMOUNT',
    'FORBIDDEN',
    'DUPLICATE_PAYMENT',
    'CONFIGURATION_ERROR',
    'REFUND_REQUIRES_GATEWAY',
  ]);
  if (config.has(c) || c.startsWith('KYC_')) return 'config';
  const definite = new Set([
    'FAILED',
    'REJECTED',
    'CANCELLED',
    'CANCELED',
    'EXPIRED',
    'INSUFFICIENT_FUNDS',
    'INVALID_RECIPIENT',
    'AMOUNT_MISMATCH',
  ]);
  if (definite.has(c)) return 'definite';
  return 'unknown';
}
