/**
 * @fileOverview Jarvis — Per-User Rate Limit
 *
 * Sliding-window limiter keyed by WhatsApp phone number, enforcing
 * RATE_LIMIT_PER_USER messages per minute (default 30). Backed by the same
 * Redis singleton as the rest of the cache layer; fails open if Redis is
 * unavailable.
 */

import { RateLimiterRedis } from 'rate-limiter-flexible';
import { getRedis, isRedisConfigured } from './redis/client';
import { KEY_PREFIX } from './redis/keys';
import { logJarvisEvent } from './jarvis-logger';

export interface JarvisRateLimitResult {
  success: boolean;
  remaining: number;
  retryAfter?: number;
  limit: number;
}

let limiter: RateLimiterRedis | null = null;
let cachedPoints = 0;

function pointsFromEnv(): number {
  const raw = process.env.RATE_LIMIT_PER_USER;
  const n = raw ? Number.parseInt(raw, 10) : 30;
  return Number.isFinite(n) && n > 0 ? n : 30;
}

function ensureLimiter(): RateLimiterRedis | null {
  if (!isRedisConfigured()) return null;
  const points = pointsFromEnv();
  if (limiter && cachedPoints === points) return limiter;
  const redis = getRedis();
  if (!redis) return null;
  limiter = new RateLimiterRedis({
    storeClient: redis as never,
    keyPrefix: `${KEY_PREFIX.replace(/:$/, '')}:rl_jarvis`,
    points,
    duration: 60,
  });
  cachedPoints = points;
  return limiter;
}

/** Consume one point for `phone`. Fails open when Redis is offline. */
export async function consumeJarvisQuota(phone: string): Promise<JarvisRateLimitResult> {
  const points = pointsFromEnv();
  const lim = ensureLimiter();
  if (!lim) {
    return { success: true, remaining: points, limit: points };
  }
  try {
    const r = await lim.consume(phone, 1);
    return { success: true, remaining: r.remainingPoints, limit: points };
  } catch (err: any) {
    if (err && typeof err === 'object' && 'msBeforeNext' in err) {
      const retryAfter = Math.ceil(err.msBeforeNext / 1000);
      void logJarvisEvent({
        kind: 'rate_limit',
        level: 'warn',
        message: 'quota exceeded',
        phone,
        extra: { limit: points, retryAfter },
      });
      return { success: false, remaining: 0, retryAfter, limit: points };
    }
    return { success: true, remaining: points, limit: points };
  }
}
