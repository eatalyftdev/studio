/**
 * Eatalyft Redis — Monitoring & Observability
 *
 * Wraps Redis INFO + slowlog + queue depth into a single export suitable
 * for /api/admin/redis/health and Prometheus scraping.
 */

import { getRedis, pingRedis } from "./client";
import { KEY_PREFIX } from "./keys";
import { getQueueStats, type QueueName } from "./queues";

const KNOWN_QUEUES: QueueName[] = [
  "notifications",
  "settlements",
  "surge",
  "analytics",
  "flights:holdexpiry",
];

// ─────────────────────────────────────────────────────────────────────────────
// Cache stats (per-vertical hit/miss counters live in their own keys)
// ─────────────────────────────────────────────────────────────────────────────

function parseInfo(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    out[line.slice(0, idx)] = line.slice(idx + 1);
  }
  return out;
}

export interface CacheStats {
  hitRate: number;
  hits: number;
  misses: number;
  memoryUsedBytes: number;
  memoryPeakBytes: number;
  keyCount: number;
  connectedClients: number;
  blockedClients: number;
  evictedKeys: number;
  expiredKeys: number;
}

export async function getCacheStats(): Promise<CacheStats | null> {
  const r = getRedis();
  if (!r) return null;
  try {
    const [statsRaw, memoryRaw, clientsRaw, dbsize] = await Promise.all([
      r.info("stats"),
      r.info("memory"),
      r.info("clients"),
      r.dbsize(),
    ]);
    const stats = parseInfo(statsRaw);
    const memory = parseInfo(memoryRaw);
    const clients = parseInfo(clientsRaw);

    const hits = Number(stats.keyspace_hits ?? 0);
    const misses = Number(stats.keyspace_misses ?? 0);
    const total = hits + misses;

    return {
      hits,
      misses,
      hitRate: total === 0 ? 0 : hits / total,
      memoryUsedBytes: Number(memory.used_memory ?? 0),
      memoryPeakBytes: Number(memory.used_memory_peak ?? 0),
      keyCount: dbsize,
      connectedClients: Number(clients.connected_clients ?? 0),
      blockedClients: Number(clients.blocked_clients ?? 0),
      evictedKeys: Number(stats.evicted_keys ?? 0),
      expiredKeys: Number(stats.expired_keys ?? 0),
    };
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Queue health
// ─────────────────────────────────────────────────────────────────────────────

export async function getQueueHealth(extras: QueueName[] = []): Promise<Record<string, unknown>> {
  const all = Array.from(new Set([...KNOWN_QUEUES, ...extras]));
  const out: Record<string, unknown> = {};
  await Promise.all(
    all.map(async (q) => {
      out[q] = (await getQueueStats(q)) ?? { error: "queue not initialised" };
    }),
  );
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// Slow log
// ─────────────────────────────────────────────────────────────────────────────

export interface SlowLogEntry {
  id: number;
  timestamp: number;
  durationMicros: number;
  command: string;
}

export async function getSlowLogs(limit = 20): Promise<SlowLogEntry[]> {
  const r = getRedis();
  if (!r) return [];
  try {
    const raw = (await (r as unknown as {
      slowlog: (...args: unknown[]) => Promise<unknown>;
    }).slowlog("GET", limit)) as Array<[number, number, number, string[]]>;
    if (!Array.isArray(raw)) return [];
    return raw.map((entry) => ({
      id: entry[0],
      timestamp: entry[1] * 1000,
      durationMicros: entry[2],
      command: Array.isArray(entry[3]) ? entry[3].join(" ") : String(entry[3]),
    }));
  } catch {
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Health check (single canonical entrypoint for /health endpoints)
// ─────────────────────────────────────────────────────────────────────────────

export interface RedisHealth {
  status: "ok" | "degraded" | "down";
  latencyMs: number | null;
  keyPrefix: string;
  cache?: CacheStats;
  queues?: Record<string, unknown>;
  errors?: string[];
}

export async function runHealthCheck(): Promise<RedisHealth> {
  const errors: string[] = [];
  const latency = await pingRedis();
  if (latency === null) {
    return {
      status: "down",
      latencyMs: null,
      keyPrefix: KEY_PREFIX,
      errors: ["Redis ping failed (REDIS_URL missing or instance unreachable)"],
    };
  }
  const cache = await getCacheStats();
  if (!cache) errors.push("INFO/dbsize failed");
  const queues = await getQueueHealth();

  let status: RedisHealth["status"] = "ok";
  if (latency > 50) status = "degraded";
  if (cache && cache.memoryPeakBytes > 0) {
    const usagePct = cache.memoryUsedBytes / cache.memoryPeakBytes;
    if (usagePct > 0.85) status = "degraded";
  }

  return { status, latencyMs: latency, keyPrefix: KEY_PREFIX, cache: cache ?? undefined, queues, errors: errors.length ? errors : undefined };
}
