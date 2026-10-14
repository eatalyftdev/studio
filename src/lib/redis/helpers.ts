/**
 * Eatalyft Redis — Reusable Helpers
 *
 * Generic primitives used by every vertical: cache-aside, distributed locks,
 * atomic counters, JSON-safe get/set, batch reads, pipelines, key builder.
 *
 * Every helper is graceful: if Redis is unavailable, cache reads return null
 * and writes are no-ops. The only exception is `withLock`, which throws
 * (locks are correctness-critical and cannot silently fail).
 */

import { getRedis } from "./client";
import { buildKey } from "./keys";

export class LockAcquisitionError extends Error {
  constructor(resource: string) {
    super(`Failed to acquire lock for resource: ${resource}`);
    this.name = "LockAcquisitionError";
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Re-export buildKey so all callers can import a single module.
// ─────────────────────────────────────────────────────────────────────────────
export { buildKey };

// ─────────────────────────────────────────────────────────────────────────────
// JSON helpers
// ─────────────────────────────────────────────────────────────────────────────

interface MemoryCacheEntry {
  value: any;
  expiresAt: number;
}
const memoryCache = new Map<string, MemoryCacheEntry>();
const localLocks = new Set<string>();

export async function safeGetJSON<T = unknown>(key: string): Promise<T | null> {
  const r = getRedis();
  if (!r) {
    const entry = memoryCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      memoryCache.delete(key);
      return null;
    }
    return entry.value as T;
  }
  try {
    const raw = await r.get(key);
    if (raw === null || raw === undefined) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[redis] safeGetJSON failed for ${key}:`, (err as Error).message);
    // Transient failure (ENOTFOUND / ETIMEDOUT) with a live client object:
    // consult the per-instance memory mirror (written by safeSetJSON's
    // error path) so abuse counters keep enforcing during the outage.
    const entry = memoryCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      memoryCache.delete(key);
      return null;
    }
    return entry.value as T;
  }
}

/**
 * Keys allowed to persist without an EX (settled/deleted by their owner, or
 * covered by a sibling TTL key). Everything else MUST carry a TTL — 30MB
 * free plan: immortal keys eventually cause evictions or write failures.
 */
const PERSISTENT_KEY_ALLOWLIST: RegExp[] = [
  /:cod:[^:]+$/, // courier COD float — deleted on settlement
  /:geo:index$/, // geo index — per-provider presence keys carry the TTL
];

/** False only for explicitly persistent families. Testable in isolation. */
export function requiresTtl(key: string): boolean {
  return !PERSISTENT_KEY_ALLOWLIST.some((re) => re.test(key));
}

export async function safeSetJSON<T>(
  key: string,
  value: T,
  ttlSeconds?: number,
): Promise<boolean> {
  if ((!ttlSeconds || ttlSeconds <= 0) && requiresTtl(key)) {
    // eslint-disable-next-line no-console
    console.warn(`[redis] rejected immortal write for ${key}: pass ttlSeconds or whitelist the family`);
    return false;
  }
  const r = getRedis();
  if (!r) {
    const ttl = (ttlSeconds && ttlSeconds > 0 ? ttlSeconds : 300) * 1000;
    memoryCache.set(key, { value, expiresAt: Date.now() + ttl });
    return true;
  }
  let payload: string;
  try {
    payload = JSON.stringify(value);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[redis] safeSetJSON: value not JSON-serializable for ${key}`);
    return false;
  }
  try {
    if (ttlSeconds && ttlSeconds > 0) {
      await r.set(key, payload, "EX", ttlSeconds);
    } else {
      await r.set(key, payload);
    }
    return true;
  } catch (err) {
    // Redis reachable at client level but the write failed (ENOTFOUND /
    // ETIMEDOUT / connection reset). Mirror to the per-instance memory cache
    // so abuse counters (OTP/IP blocks) keep enforcing during the outage
    // window instead of silently resetting.
    // eslint-disable-next-line no-console
    console.warn(`[redis] safeSetJSON failed for ${key}:`, (err as Error).message);
    const ttl = (ttlSeconds && ttlSeconds > 0 ? ttlSeconds : 300) * 1000;
    try {
      memoryCache.set(key, { value, expiresAt: Date.now() + ttl });
    } catch {
      /* memory fallback is best-effort */
    }
    return true;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Cache-aside (the workhorse — used by all GET endpoints)
// ─────────────────────────────────────────────────────────────────────────────

export interface WithCacheOptions {
  /** Force a refresh even if cache hit. */
  bypassCache?: boolean;
  /** Allow caching of null/undefined results (default false — prevents negative caching surprises). */
  cacheNulls?: boolean;
}

export async function withCache<T>(
  key: string,
  ttlSeconds: number,
  fetchFn: () => Promise<T>,
  opts: WithCacheOptions = {},
): Promise<T> {
  if (!opts.bypassCache) {
    const cached = await safeGetJSON<T>(key);
    if (cached !== null && cached !== undefined) return cached;
  }
  const fresh = await fetchFn();
  if (fresh !== null && fresh !== undefined) {
    await safeSetJSON(key, fresh, ttlSeconds);
  } else if (opts.cacheNulls) {
    await safeSetJSON(key, fresh as T, ttlSeconds);
  }
  return fresh;
}

// ─────────────────────────────────────────────────────────────────────────────
// Distributed lock — SET NX PX, with random token + safe release via Lua.
// ─────────────────────────────────────────────────────────────────────────────

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

export async function withLock<T>(
  resource: string,
  ttlMs: number,
  workFn: () => Promise<T>,
  opts: { retryDelayMs?: number; maxRetries?: number } = {},
): Promise<T> {
  const r = getRedis();
  if (!r) {
    // Local in-memory lock fallback when Redis is absent
    const maxRetries = opts.maxRetries ?? 5;
    const retryDelay = opts.retryDelayMs ?? 50;
    let acquired = false;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (!localLocks.has(resource)) {
        localLocks.add(resource);
        acquired = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, retryDelay));
    }
    if (!acquired) throw new LockAcquisitionError(resource);
    try {
      return await workFn();
    } finally {
      localLocks.delete(resource);
    }
  }

  const lockKey = buildKey("lock", resource);
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const retryDelay = opts.retryDelayMs ?? 50;
  const maxRetries = opts.maxRetries ?? 0;

  let acquired = false;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await r.set(lockKey, token, "PX", ttlMs, "NX");
    if (res === "OK") {
      acquired = true;
      break;
    }
    if (attempt < maxRetries) {
      await new Promise((resolve) => setTimeout(resolve, retryDelay));
    }
  }
  if (!acquired) throw new LockAcquisitionError(resource);

  try {
    return await workFn();
  } finally {
    try {
      await r.eval(RELEASE_LOCK_LUA, 1, lockKey, token);
    } catch {
      /* lock will expire via TTL */
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Atomic counters
// ─────────────────────────────────────────────────────────────────────────────

export async function atomicIncrement(
  key: string,
  ttlSeconds?: number,
  by = 1,
): Promise<number> {
  const r = getRedis();
  if (!r) return 0;
  const next = by === 1 ? await r.incr(key) : await r.incrby(key, by);
  if (ttlSeconds && ttlSeconds > 0 && next === by) {
    // First increment — set TTL.
    await r.expire(key, ttlSeconds);
  }
  return next;
}

export async function atomicDecrement(key: string, by = 1, ttlSeconds = 3600): Promise<number> {
  const r = getRedis();
  if (!r) return 0;
  const next = by === 1 ? await r.decr(key) : await r.decrby(key, by);
  if (ttlSeconds > 0) {
    // Every counter key carries an expiry — no immortal keys on the free plan.
    await r.expire(key, ttlSeconds);
  }
  return next;
}

// ─────────────────────────────────────────────────────────────────────────────
// Batch reads
// ─────────────────────────────────────────────────────────────────────────────

export async function mGetCached<T = unknown>(keys: string[]): Promise<Array<T | null>> {
  if (keys.length === 0) return [];
  const r = getRedis();
  if (!r) return keys.map(() => null);
  try {
    const raw = await r.mget(...keys);
    return raw.map((v) => {
      if (v === null) return null;
      try {
        return JSON.parse(v) as T;
      } catch {
        return null;
      }
    });
  } catch {
    return keys.map(() => null);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Pipeline — for batched writes after a DB query
// ─────────────────────────────────────────────────────────────────────────────

export type PipelineOp =
  | { type: "set"; key: string; value: unknown; ttlSeconds?: number }
  | { type: "del"; key: string }
  | { type: "expire"; key: string; ttlSeconds: number };

export async function runPipeline(ops: PipelineOp[]): Promise<unknown[]> {
  const r = getRedis();
  if (!r || ops.length === 0) return [];
  const p = r.pipeline();
  for (const op of ops) {
    if (op.type === "set") {
      const v = typeof op.value === "string" ? op.value : JSON.stringify(op.value);
      if (op.ttlSeconds) p.set(op.key, v, "EX", op.ttlSeconds);
      else p.set(op.key, v);
    } else if (op.type === "del") {
      p.del(op.key);
    } else if (op.type === "expire") {
      p.expire(op.key, op.ttlSeconds);
    }
  }
  const results = await p.exec();
  return (results ?? []).map(([err, v]) => (err ? null : v));
}

// ─────────────────────────────────────────────────────────────────────────────
// Key deletion
// ─────────────────────────────────────────────────────────────────────────────

export async function delKey(...keys: string[]): Promise<number> {
  const r = getRedis();
  if (!r || keys.length === 0) return 0;
  try {
    return await r.del(...keys);
  } catch {
    return 0;
  }
}
