/**
 * Capped backoff + give-up for the Supabase realtime socket.
 *
 * When the realtime host is unreachable (NXDOMAIN, wrong project ref, or the
 * project being paused) the stock client keeps scheduling reconnects forever
 * with an unbounded delay ladder — a browser tab hammering a dead host for as
 * long as it stays open, with no signal anywhere that realtime is gone.
 *
 * This wraps `reconnectAfterMs`, which realtime-js calls with the current
 * attempt number before scheduling each retry, so it is the one hook that sees
 * every failure. After `maxAttempts` it reports `degraded` and invokes
 * `onGiveUp`, which the caller uses to call `disconnect()` — that is what
 * actually stops the loop, because returning a large delay only defers it.
 *
 * Pure state machine: no DOM, no network, no supabase import. That keeps it
 * testable without a socket, and lets the same object back both the UI badge
 * and a console log line.
 */

export type RealtimeStatus = 'idle' | 'retrying' | 'connected' | 'degraded';

export interface RealtimeGuardOptions {
  /** Failures tolerated before giving up. */
  maxAttempts?: number;
  /** First retry delay. */
  baseDelayMs?: number;
  /** Hard ceiling on any single delay. */
  maxDelayMs?: number;
  /** Invoked once, when the guard gives up. Caller disconnects. */
  onGiveUp?: (info: { attempts: number }) => void;
  onStatusChange?: (status: RealtimeStatus) => void;
  /** Injectable for deterministic tests. */
  random?: () => number;
}

export interface RealtimeGuardState {
  status: RealtimeStatus;
  /** Last attempt number reported by realtime-js (1-based). */
  attempts: number;
  /** Delay that will be used for the next retry, ms. */
  nextDelayMs: number | null;
  /** Set once when degraded. */
  stoppedAt: string | null;
}

export interface RealtimeGuard {
  /** Pass straight to `createClient(..., { realtime: { reconnectAfterMs } })`. */
  reconnectAfterMs: (tries: number) => number;
  /** Reset the ladder after a successful (re)connect. */
  markConnected: () => void;
  getState: () => RealtimeGuardState;
  subscribe: (fn: (s: RealtimeGuardState) => void) => () => void;
}

export const DEFAULT_MAX_ATTEMPTS = 8;
export const DEFAULT_BASE_DELAY_MS = 500;
export const DEFAULT_MAX_DELAY_MS = 30_000;

/**
 * Exponential with full jitter, capped.
 *
 * Jitter is deliberate: without it every tab that lost the same host retries
 * in lockstep. `random` is injectable purely so tests can pin the value; the
 * default is Math.random.
 */
export function reconnectDelay(
  tries: number,
  opts: { baseDelayMs?: number; maxDelayMs?: number; random?: () => number } = {},
): number {
  const { baseDelayMs = DEFAULT_BASE_DELAY_MS, maxDelayMs = DEFAULT_MAX_DELAY_MS, random = Math.random } = opts;
  const safeTries = Math.max(1, Math.floor(tries));
  const raw = baseDelayMs * 2 ** (safeTries - 1);
  const capped = Math.min(maxDelayMs, raw);
  // Full jitter in [capped/2, capped].
  return Math.round(capped / 2 + random() * (capped / 2));
}

export function createRealtimeGuard(options: RealtimeGuardOptions = {}): RealtimeGuard {
  const {
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    baseDelayMs = DEFAULT_BASE_DELAY_MS,
    maxDelayMs = DEFAULT_MAX_DELAY_MS,
    onGiveUp,
    onStatusChange,
    random,
  } = options;

  let state: RealtimeGuardState = {
    status: 'idle',
    attempts: 0,
    nextDelayMs: null,
    stoppedAt: null,
  };
  const listeners = new Set<(s: RealtimeGuardState) => void>();
  let gaveUp = false;

  const emit = (next: RealtimeGuardState): void => {
    const changed =
      next.status !== state.status ||
      next.attempts !== state.attempts ||
      next.nextDelayMs !== state.nextDelayMs ||
      next.stoppedAt !== state.stoppedAt;
    state = next;
    if (!changed) return;
    for (const fn of listeners) {
      try {
        fn(state);
      } catch {
        /* a bad subscriber must not break the socket */
      }
    }
    if (onStatusChange) {
      try {
        onStatusChange(state.status);
      } catch {
        /* ditto */
      }
    }
  };

  const reconnectAfterMs = (tries: number): number => {
    const attempt = Math.max(1, Math.floor(tries));

    if (attempt >= maxAttempts) {
      if (!gaveUp) {
        gaveUp = true;
        emit({
          status: 'degraded',
          attempts: attempt,
          nextDelayMs: maxDelayMs,
          stoppedAt: new Date().toISOString(),
        });
        try {
          onGiveUp?.({ attempts: attempt });
        } catch {
          /* giving up must still be safe */
        }
      }
      return maxDelayMs;
    }

    const delay = reconnectDelay(attempt, { baseDelayMs, maxDelayMs, random });
    emit({ status: 'retrying', attempts: attempt, nextDelayMs: delay, stoppedAt: null });
    return delay;
  };

  return {
    reconnectAfterMs,
    markConnected: () => {
      // A successful connect resets the ladder; without this a single blip
      // would count toward the give-up budget forever.
      if (state.status === 'connected' && state.attempts === 0) return;
      emit({ status: 'connected', attempts: 0, nextDelayMs: null, stoppedAt: null });
    },
    getState: () => state,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/** Live store so UI can render a degraded badge without prop drilling. */
const store = { state: { status: 'idle', attempts: 0, nextDelayMs: null, stoppedAt: null } as RealtimeGuardState };
const storeListeners = new Set<(s: RealtimeGuardState) => void>();

export function publishRealtimeState(next: RealtimeGuardState): void {
  store.state = next;
  for (const fn of storeListeners) {
    try {
      fn(next);
    } catch {
      /* ignore */
    }
  }
}

export function readRealtimeState(): RealtimeGuardState {
  return store.state;
}

export function subscribeRealtimeState(fn: (s: RealtimeGuardState) => void): () => void {
  storeListeners.add(fn);
  return () => storeListeners.delete(fn);
}
