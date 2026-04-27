/**
 * @fileOverview EataLyft — Jarvis Activity Logger
 *
 * Single source of truth for everything the Jarvis AI bridge does on the
 * platform. Writes structured events to the Firestore `jarvis_logs`
 * collection so the Jarvis Command Center admin page can render them in
 * real time, and bumps daily counters in `jarvis_metrics/{YYYY-MM-DD}` so
 * dashboard tiles stay cheap to render.
 *
 * Event kinds we capture:
 *   - 'webhook'    — Meta webhook receipts + signature decisions
 *   - 'bridge'     — Forwards to / responses from the Python Jarvis service
 *   - 'auth'       — Bearer token / X-User-Id checks on /api/v1/*
 *   - 'rate_limit' — Sliding-window rate-limit decisions
 *   - 'api'        — Every /api/v1/* request (route, status, latency, user)
 *   - 'intent'     — High-level outcomes (BOOK_RIDE, SEND_PARCEL, …) that
 *                    Jarvis emits when an action completes successfully
 *
 * The logger never throws — failures are swallowed so a broken Firestore
 * client cannot take down a hot API path.
 */

import { logger as stdoutLogger } from '@/lib/server-logger';

export type JarvisLogLevel = 'info' | 'warn' | 'error';
export type JarvisLogKind =
  | 'webhook'
  | 'bridge'
  | 'auth'
  | 'rate_limit'
  | 'api'
  | 'intent';
export type JarvisLogStatus = 'open' | 'acknowledged' | 'resolved';

export interface JarvisLogEntry {
  kind: JarvisLogKind;
  level: JarvisLogLevel;
  message: string;
  /** API route or webhook path (e.g. '/api/v1/rides/request'). */
  route?: string;
  /** Eatalyft user ID (auth subject) when known. */
  userId?: string;
  /** Caller phone number (E.164) when the event originates from WhatsApp. */
  phone?: string;
  /** Intent name when known: BOOK_RIDE, SEND_PARCEL, ORDER_FOOD, … */
  intent?: string;
  /** HTTP status (api / bridge events). */
  httpStatus?: number;
  /** Duration of the operation in milliseconds. */
  durationMs?: number;
  /** True iff the operation succeeded. */
  ok?: boolean;
  /** Free-form structured payload (request body summary, error message, …). */
  extra?: Record<string, unknown>;
}

/**
 * Today's metrics-bucket document ID, e.g. `2026-04-26`.
 * Counters live in `jarvis_metrics/{YYYY-MM-DD}` so the admin dashboard
 * can render the day's numbers from a single doc read.
 */
function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Write a structured Jarvis event. Always logs to stdout; in production it
 * also persists to Firestore + bumps the daily metrics counters.
 *
 * Usage:
 *   await logJarvisEvent({
 *     kind: 'api', level: 'info', message: 'request',
 *     route: '/api/v1/rides/request', userId, ok: true, httpStatus: 200,
 *     durationMs: 142,
 *   });
 */
export async function logJarvisEvent(entry: JarvisLogEntry): Promise<void> {
  // Always echo to the standard logger so devs see it in workflow logs.
  const line = `[jarvis:${entry.kind}] ${entry.message}`;
  if (entry.level === 'error') stdoutLogger.error(line, { route: entry.route, userId: entry.userId, durationMs: entry.durationMs, extra: entry.extra });
  else if (entry.level === 'warn') stdoutLogger.warn(line, { route: entry.route, userId: entry.userId, durationMs: entry.durationMs, extra: entry.extra });
  else stdoutLogger.info(line, { route: entry.route, userId: entry.userId, durationMs: entry.durationMs, extra: entry.extra });

  // Skip Firestore writes in dev to keep the local console quiet.
  if (process.env.NODE_ENV !== 'production' && process.env.JARVIS_LOG_PERSIST !== '1') {
    return;
  }

  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return;

    const FieldValue = (await import('firebase-admin/firestore')).FieldValue;
    const doc = {
      kind: entry.kind,
      level: entry.level,
      message: entry.message,
      route: entry.route ?? null,
      userId: entry.userId ?? null,
      phone: entry.phone ?? null,
      intent: entry.intent ?? null,
      httpStatus: entry.httpStatus ?? null,
      durationMs: entry.durationMs ?? null,
      ok: entry.ok ?? null,
      extra: entry.extra ?? null,
      status: (entry.level === 'info' ? 'resolved' : 'open') as JarvisLogStatus,
      timestamp: FieldValue.serverTimestamp(),
    };

    // Fire-and-forget: never await on the hot path beyond this microtask.
    await Promise.allSettled([
      db.collection('jarvis_logs').add(doc),
      bumpDailyCounters(db, FieldValue, entry),
    ]);
  } catch {
    /* never crash because the logger failed */
  }
}

/**
 * Maintain a single rollup doc per day so the admin dashboard can render
 * "today's totals" with a single Firestore read instead of an aggregation.
 */
async function bumpDailyCounters(
  db: any,
  FieldValue: any,
  entry: JarvisLogEntry,
): Promise<void> {
  const ref = db.collection('jarvis_metrics').doc(todayKey());
  const updates: Record<string, any> = {
    updatedAt: FieldValue.serverTimestamp(),
    [`total.${entry.kind}`]: FieldValue.increment(1),
    [`level.${entry.level}`]: FieldValue.increment(1),
  };
  if (entry.intent) updates[`intent.${entry.intent}`] = FieldValue.increment(1);
  if (entry.ok === true) updates['ok.true'] = FieldValue.increment(1);
  if (entry.ok === false) updates['ok.false'] = FieldValue.increment(1);
  if (typeof entry.durationMs === 'number') {
    updates['latency.sumMs'] = FieldValue.increment(entry.durationMs);
    updates['latency.count'] = FieldValue.increment(1);
  }
  await ref.set(updates, { merge: true });
}

/**
 * Convenience wrapper for instrumenting a Jarvis V1 API route. Captures
 * start time, runs the handler, and logs the outcome (success or thrown
 * error) before returning the response.
 */
export async function withJarvisLogging<T>(
  meta: { route: string; userId?: string; intent?: string },
  fn: () => Promise<T>,
): Promise<T> {
  const start = Date.now();
  try {
    const result = await fn();
    void logJarvisEvent({
      kind: 'api',
      level: 'info',
      message: 'request',
      ...meta,
      ok: true,
      durationMs: Date.now() - start,
    });
    return result;
  } catch (err) {
    void logJarvisEvent({
      kind: 'api',
      level: 'error',
      message: err instanceof Error ? err.message : 'request failed',
      ...meta,
      ok: false,
      durationMs: Date.now() - start,
      extra: { error: err instanceof Error ? err.stack : String(err) },
    });
    throw err;
  }
}
