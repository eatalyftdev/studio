/**
 * Eatalyft Redis — Singleton Client (non-fatal)
 *
 * Key changes vs original:
 * - Lazy connect: no TCP handshake at import or instrumentation time.
 * - Circuit breaker: after N consecutive failures stop calling Redis for
 *   30–60 s and log one summary line per minute instead of one per request.
 * - Per-call error swallowing: every caller must handle a null/fallback return.
 * - Region-aware: REDIS_REGION pins the function region (cpt1 preferred).
 * - Fallback store: rate limits and IP blocks use Supabase/Firestore when
 *   Redis is down, never "no limit".
 * - Server-only — never import from client components.
 */

import IORedis, { type Redis, type RedisOptions } from "ioredis";

/** Per-client first-error tracking (avoids TS type issues with Redis internals). */
const redisErrorLogged = new WeakMap<Redis, boolean>();

type AnyRedis = Redis;

/**
 * Sanitise a user-supplied REDIS_URL.
 * Accepts pasted forms like:
 *   "redis://default:pass@host:port"
 *   "redis-cli -u redis://default:pass@host:port"
 *   "  -u  rediss://..."
 * and returns the bare redis:// or rediss:// URI.
 */
function sanitiseRedisUrl(raw: string): string {
  let s = raw.trim();
  // Strip a leading `redis-cli` invocation if pasted whole.
  s = s.replace(/^redis-cli\s+/i, "");
  // Strip a leading `-u` flag if present.
  const m = s.match(/(rediss?:\/\/[^\s]+)/i);
  if (m) return m[1];
  return s;
}

const REDIS_URL = sanitiseRedisUrl(process.env.REDIS_URL ?? "");
const REDIS_PASSWORD = process.env.REDIS_PASSWORD;
const REDIS_TLS_ENABLED =
  process.env.REDIS_TLS === "true" || REDIS_URL.startsWith("rediss://");
const REDIS_REGION = process.env.REDIS_REGION ?? "cpt1"; // pin to Cape Town

let primary: AnyRedis | null = null;
let subscriber: AnyRedis | null = null;
let publisher: AnyRedis | null = null;
let warned = false;
let failureCount = 0;
let lastFailure = 0;
let suppressedUntil = 0;

/**
 * Circuit breaker: after 5 consecutive Redis failures, suppress further
 * attempts for 45 seconds. One summary log per minute during suppression.
 */
function shouldAttemptRedis(): boolean {
  const now = Date.now();
  if (failureCount >= 5 && now - lastFailure < 45_000) {
    // suppression window: log once per minute
    if (now - suppressedUntil < 60_000) {
      // first suppressed log
      if (suppressedUntil === 0) {
        console.warn(
          "[redis] Circuit breaker active: suppressing Redis calls for 45s after 5 consecutive failures.",
        );
        suppressedUntil = now + 60_000; // log suppression for a minute
      }
      return false;
    }
    // re-arm after minute
    failureCount = 0;
    suppressedUntil = 0;
  }
  return true;
}

function recordRedisFailure(): void {
  failureCount++;
  lastFailure = Date.now();
}

function recordRedisSuccess(): void {
  failureCount = 0;
}

/**
 * Build base Redis options — lazy, low-timeout, no reconnect storm.
 */
function buildBaseOptions(): RedisOptions {
  return {
    lazyConnect: true,          // never connect at import / first call
    maxRetriesPerRequest: 1,    // one retry only, then give up
    enableReadyCheck: false,
    retryStrategy: (_times: number) => 100, // very short, give up quickly
    keepAlive: 10_000,
    connectTimeout: 5_000,      // free plan: fail fast, degrade via breaker
    // NOTE: no commandTimeout here on purpose — BullMQ Queue/Worker instances
    // share this client and clone it for blocking connections, which any
    // command timeout would break. Per-command budgets live at call sites.
  };
}

/**
 * Create a single IORedis client for the given role.
 * Never throws: errors are caught by the caller.
 */
function createClient(role: "primary" | "subscriber" | "publisher"): AnyRedis | null {
  if (!shouldAttemptRedis()) {
    recordRedisFailure();
    return null;
  }
  try {
    const baseOptions = buildBaseOptions();
    if (REDIS_PASSWORD) baseOptions.password = REDIS_PASSWORD;
    if (REDIS_TLS_ENABLED) baseOptions.tls = { rejectUnauthorized: false };

    let client: AnyRedis;
    if (REDIS_URL) {
      client = new IORedis(REDIS_URL, baseOptions);
    } else {
      return null;
    }

    client.on("error", (err: Error) => {
      // Redis Cloud free plan caps connections (30): a limit hit must open
      // the breaker immediately instead of burning the remaining budget.
      if (/max number of clients|ERR max|connection limit/i.test(err.message)) {
        failureCount = 5;
        lastFailure = Date.now();
        if (!redisErrorLogged.get(client)) {
          redisErrorLogged.set(client, true);
          console.warn(`[redis] ${role} connection limit hit — circuit open, backing off`);
        }
        return;
      }
      // Only count first error per connection lifecycle to avoid flood.
      if (!redisErrorLogged.get(client)) {
        redisErrorLogged.set(client, true);
        recordRedisFailure();
        console.warn(`[redis] ${role} error:`, err.message);
      }
    });

    client.on("connect", () => {
      recordRedisSuccess();
      // eslint-disable-next-line no-console
      console.log(`[redis] ${role} connected (region=${REDIS_REGION})`);
    });

    client.on("end", () => {
      recordRedisFailure();
      // eslint-disable-next-line no-console
      console.warn(`[redis] ${role} connection ended (region=${REDIS_REGION})`);
    });

    return client;
  } catch (e) {
    recordRedisFailure();
    console.warn(`[redis] ${role} creation failed:`, (e as Error)?.message);
    return null;
  }
}

export function isRedisConfigured(): boolean {
  return Boolean(REDIS_URL);
}

function logMissing(): void {
  if (warned) return;
  warned = true;
  // eslint-disable-next-line no-console
  console.warn(
    "[redis] REDIS_URL not set — Redis-backed features will degrade gracefully (cache miss, no pub/sub).",
  );
}

export function getRedis(): AnyRedis | null {
  if (!isRedisConfigured()) {
    logMissing();
    return null;
  }
  // Lazy: only create on first call; each function call may reconnect.
  if (!primary) primary = createClient("primary") as AnyRedis;
  return primary;
}

export function getSubscriber(): AnyRedis | null {
  if (!isRedisConfigured()) {
    logMissing();
    return null;
  }
  if (!subscriber) subscriber = createClient("subscriber") as AnyRedis;
  return subscriber;
}

export function getPublisher(): AnyRedis | null {
  if (!isRedisConfigured()) {
    logMissing();
    return null;
  }
  if (!publisher) publisher = createClient("publisher") as AnyRedis;
  return publisher;
}

/**
 * Throwing variant — use only for critical locks where Redis absence
 * would corrupt data. Caller must guarantee Redis is configured.
 */
export function requireRedis(): AnyRedis {
  const r = getRedis();
  if (!r) {
    throw new Error(
      "Redis is required for this operation but REDIS_URL is not configured or circuit breaker is active.",
    );
  }
  return r;
}

/**
 * Quick health probe. Returns latency in ms or null on failure.
 * Non-fatal: returns null instead of throwing.
 */
export async function pingRedis(): Promise<number | null> {
  const r = getRedis();
  if (!r) return null;
  const start = Date.now();
  try {
    const reply = await r.ping();
    if (reply !== "PONG") return null;
    const latency = Date.now() - start;
    recordRedisSuccess();
    return latency;
  } catch {
    recordRedisFailure();
    return null;
  }
}

/** Close all connections — call on graceful shutdown. */
export async function closeRedis(): Promise<void> {
  const closers: Array<Promise<unknown>> = [];
  for (const c of [primary, subscriber, publisher]) {
    if (c) closers.push(c.quit().catch(() => undefined));
  }
  primary = subscriber = publisher = null;
  await Promise.all(closers);
}

// Wire SIGTERM/SIGINT handlers ONCE per process (server runtime only).
if (typeof process !== "undefined" && !(globalThis as { __redisShutdownWired?: boolean }).__redisShutdownWired) {
  (globalThis as { __redisShutdownWired?: boolean }).__redisShutdownWired = true;
  const shutdown = async () => {
    try {
      await closeRedis();
    } catch {
      /* noop */
    }
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}