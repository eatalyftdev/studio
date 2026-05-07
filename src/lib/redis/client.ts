/**
 * Eatalyft Redis — Singleton Client
 *
 * Provides three lazily-initialised connections (ioredis requires SEPARATE
 * connections for subscriber and publisher). Supports:
 *   - Single-node (REDIS_URL)
 *   - Cluster mode (REDIS_CLUSTER_NODES)
 *   - TLS (auto via rediss:// or REDIS_TLS=true)
 *   - Exponential reconnect backoff
 *   - Graceful shutdown on SIGTERM/SIGINT
 *
 * Server-only — never import this from client components.
 */

import IORedis, { type Redis, type RedisOptions, type Cluster } from "ioredis";

type AnyRedis = Redis | Cluster;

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
const REDIS_CLUSTER_NODES = process.env.REDIS_CLUSTER_NODES ?? "";
const REDIS_PASSWORD = process.env.REDIS_PASSWORD;
const REDIS_TLS_ENABLED =
  process.env.REDIS_TLS === "true" || REDIS_URL.startsWith("rediss://");

let primary: AnyRedis | null = null;
let subscriber: AnyRedis | null = null;
let publisher: AnyRedis | null = null;
let warned = false;

export function isRedisConfigured(): boolean {
  return Boolean(REDIS_URL || REDIS_CLUSTER_NODES);
}

function logMissing(): void {
  if (warned) return;
  warned = true;
  // eslint-disable-next-line no-console
  console.warn(
    "[redis] REDIS_URL not set — Redis-backed features will degrade gracefully (cache miss, no pub/sub).",
  );
}

function buildRetryStrategy(): (times: number) => number {
  return (times: number) => {
    // 100ms, 200ms, 400ms, ... capped at 10s
    const delay = Math.min(100 * 2 ** Math.min(times, 7), 10_000);
    return delay;
  };
}

function createClient(role: "primary" | "subscriber" | "publisher"): AnyRedis {
  const baseOptions: RedisOptions = {
    lazyConnect: false,
    maxRetriesPerRequest: role === "subscriber" ? null : 3,
    enableReadyCheck: true,
    retryStrategy: buildRetryStrategy(),
    reconnectOnError(err) {
      const target = "READONLY";
      return err.message.includes(target);
    },
    keepAlive: 30_000,
    connectionName: `eatalyft-${role}`,
  };

  if (REDIS_PASSWORD) baseOptions.password = REDIS_PASSWORD;
  if (REDIS_TLS_ENABLED) baseOptions.tls = { rejectUnauthorized: false };

  let client: AnyRedis;

  if (REDIS_CLUSTER_NODES) {
    const nodes = REDIS_CLUSTER_NODES.split(",")
      .map((n) => n.trim())
      .filter(Boolean)
      .map((n) => {
        const [host, port] = n.split(":");
        return { host, port: Number(port) || 6379 };
      });
    client = new IORedis.Cluster(nodes, {
      redisOptions: baseOptions,
      scaleReads: "slave",
      enableReadyCheck: true,
    });
  } else {
    client = new IORedis(REDIS_URL, baseOptions);
  }

  client.on("connect", () => {
    // eslint-disable-next-line no-console
    console.log(`[redis] ${role} connected`);
  });
  client.on("error", (err: Error) => {
    // eslint-disable-next-line no-console
    console.error(`[redis] ${role} error:`, err.message);
  });
  client.on("end", () => {
    // eslint-disable-next-line no-console
    console.warn(`[redis] ${role} connection ended`);
  });

  return client;
}

export function getRedis(): AnyRedis | null {
  if (!isRedisConfigured()) {
    logMissing();
    return null;
  }
  if (!primary) primary = createClient("primary");
  return primary;
}

export function getSubscriber(): AnyRedis | null {
  if (!isRedisConfigured()) {
    logMissing();
    return null;
  }
  if (!subscriber) subscriber = createClient("subscriber");
  return subscriber;
}

export function getPublisher(): AnyRedis | null {
  if (!isRedisConfigured()) {
    logMissing();
    return null;
  }
  if (!publisher) publisher = createClient("publisher");
  return publisher;
}

/**
 * Throwing variant — use inside critical code paths that absolutely
 * require Redis (e.g. seat reservation locks).
 */
export function requireRedis(): AnyRedis {
  const r = getRedis();
  if (!r) {
    throw new Error(
      "Redis is required for this operation but REDIS_URL is not configured.",
    );
  }
  return r;
}

/** Quick health probe. Returns latency in ms or null on failure. */
export async function pingRedis(): Promise<number | null> {
  const r = getRedis();
  if (!r) return null;
  const start = Date.now();
  try {
    const reply = await r.ping();
    if (reply !== "PONG") return null;
    return Date.now() - start;
  } catch {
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
