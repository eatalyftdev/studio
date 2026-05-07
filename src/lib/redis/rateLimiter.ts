/**
 * Eatalyft Redis — Rate Limiting
 *
 * Built on `rate-limiter-flexible` with the Redis backend. Each named limiter
 * has fixed semantics and is exported as a ready-to-call helper that returns
 * { success, remaining, retryAfter? }.
 *
 * If Redis is unavailable, all limiters fail-open (success=true) — matching
 * the rest of the cache layer's graceful-degradation strategy.
 */

import { RateLimiterRedis, type RateLimiterRes } from "rate-limiter-flexible";
import { getRedis, isRedisConfigured } from "./client";
import { KEY_PREFIX } from "./keys";

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  retryAfter?: number; // seconds
  limit: number;
}

interface LimiterDef {
  name: string;
  points: number;
  durationSeconds: number;
  blockSeconds?: number;
}

const DEFINITIONS: Record<string, LimiterDef> = {
  API_GENERAL: { name: "rl_general", points: 100, durationSeconds: 60 },
  API_AUTH: { name: "rl_auth", points: 5, durationSeconds: 900, blockSeconds: 900 },
  API_SEARCH: { name: "rl_search", points: 30, durationSeconds: 60 },
  API_BOOKING: { name: "rl_booking", points: 10, durationSeconds: 60 },
  DRIVER_LOCATION: { name: "rl_driverloc", points: 1, durationSeconds: 1 },
};

const limiters = new Map<string, RateLimiterRedis>();

function getLimiter(key: keyof typeof DEFINITIONS): RateLimiterRedis | null {
  if (!isRedisConfigured()) return null;
  if (limiters.has(key)) return limiters.get(key)!;
  const def = DEFINITIONS[key];
  const client = getRedis();
  if (!client) return null;
  const limiter = new RateLimiterRedis({
    storeClient: client,
    keyPrefix: `${KEY_PREFIX}ratelimit:${def.name}`,
    points: def.points,
    duration: def.durationSeconds,
    blockDuration: def.blockSeconds,
  });
  limiters.set(key, limiter);
  return limiter;
}

function buildResult(def: LimiterDef, res: RateLimiterRes | null, success: boolean): RateLimitResult {
  if (!res) {
    return { success, remaining: def.points, limit: def.points };
  }
  return {
    success,
    remaining: res.remainingPoints,
    retryAfter: success ? undefined : Math.ceil(res.msBeforeNext / 1000),
    limit: def.points,
  };
}

async function consume(
  key: keyof typeof DEFINITIONS,
  identifier: string,
  cost = 1,
): Promise<RateLimitResult> {
  const def = DEFINITIONS[key];
  const limiter = getLimiter(key);
  if (!limiter) return { success: true, remaining: def.points, limit: def.points };
  try {
    const res = await limiter.consume(identifier, cost);
    return buildResult(def, res, true);
  } catch (rejection) {
    if (rejection instanceof Error) {
      // Redis error — fail open.
      return { success: true, remaining: def.points, limit: def.points };
    }
    return buildResult(def, rejection as RateLimiterRes, false);
  }
}

// Public limiter helpers ─────────────────────────────────────────────────────

export const rateLimit = {
  general: (ip: string) => consume("API_GENERAL", ip),
  auth: (ip: string) => consume("API_AUTH", ip),
  search: (userId: string) => consume("API_SEARCH", userId),
  booking: (userId: string) => consume("API_BOOKING", userId),
  driverLocation: (driverId: string) => consume("DRIVER_LOCATION", driverId),
};

/** For use in HTTP handlers — apply the standard 429 headers. */
export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(Math.max(0, result.remaining)),
  };
  if (!result.success && result.retryAfter !== undefined) {
    headers["Retry-After"] = String(result.retryAfter);
  }
  return headers;
}
