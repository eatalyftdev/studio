/**
 * Shared abuse store (OTP + login). Redis/Upstash fast path with Supabase
 * persistence so blocks survive restarts and work across instances.
 * Checked FIRST by OTP flows and (Phase 3 wiring) auth middleware.
 *
 * Rules:
 * - 3 failed OTP/login attempts with no success from an IP → 5h IP block.
 * - Per-phone OTP flood → escalation ladder from knobs (default 1h/6h/24h).
 * - Strike counters persist in otp_blocks; Redis carries hot reads.
 */
import { loadOtpKnobs } from './config';
import { activeBlock, clearBlock, recordStrike } from './store';
import { safeGetJSON, safeSetJSON } from '@/lib/redis/helpers';

const REDIS_PREFIX = 'otp:block:';
const IP_FAIL_PREFIX = 'otp:ipfail:';
const IP_FAIL_WINDOW_SEC = 3600;

async function redisGet(key: string): Promise<string | null> {
  const v = await safeGetJSON<string>(key);
  return typeof v === 'string' ? v : null;
}

/** True when subject is currently blocked (Redis first, DB fallback). */
export async function isBlocked(subjectType: string, subjectValue: string): Promise<{ blocked: boolean; retryAfterSec: number }> {
  if (!subjectValue) return { blocked: false, retryAfterSec: 0 };
  const hot = await redisGet(`${REDIS_PREFIX}${subjectType}:${subjectValue}`);
  if (hot) {
    const until = Number(hot);
    if (Number.isFinite(until) && until > Date.now()) {
      return { blocked: true, retryAfterSec: Math.ceil((until - Date.now()) / 1000) };
    }
  }
  const row = await activeBlock(subjectType, subjectValue).catch(() => null);
  if (!row) return { blocked: false, retryAfterSec: 0 };
  const retry = Math.max(0, Math.ceil((new Date(row.blocked_until).getTime() - Date.now()) / 1000));
  if (retry <= 0) return { blocked: false, retryAfterSec: 0 };
  return { blocked: true, retryAfterSec: retry };
}

async function mirrorToRedis(subjectType: string, subjectValue: string, blockedUntilMs: number): Promise<void> {
  await safeSetJSON(`${REDIS_PREFIX}${subjectType}:${subjectValue}`, String(blockedUntilMs), Math.max(60, Math.ceil((blockedUntilMs - Date.now()) / 1000)));
}

/** Escalation ladder: strike n → ladder[n-1] hours (last rung repeats). Pure. */
export function ladderHours(ladder: number[], strikes: number): number {
  const safe = ladder.length > 0 ? ladder : [1, 6, 24];
  return safe[Math.min(Math.max(strikes, 1) - 1, safe.length - 1)];
}

/** Escalating phone block: strike n → ladder[n-1] hours (last rung repeats). */
export async function blockPhone(phoneHash: string, reason: string): Promise<number> {
  const knobs = await loadOtpKnobs();
  const current = await activeBlock('phone', phoneHash).catch(() => null);
  const strikes = (current?.strike_count ?? 0) + 1;
  const hours = ladderHours(knobs.blockHours, strikes);
  const row = await recordStrike('phone', phoneHash, reason, hours);
  await mirrorToRedis('phone', phoneHash, new Date(row.blocked_until).getTime());
  return Math.round(hours * 3600);
}

/** Shared IP failure counter: 3 fails in the window → 5h block. */
export async function recordIpFailure(ip: string): Promise<{ blocked: boolean; retryAfterSec: number }> {
  const key = `${IP_FAIL_PREFIX}${ip}`;
  const raw = await redisGet(key);
  const fails = (raw ? Number(raw) : 0) + 1;
  await safeSetJSON(key, String(fails), IP_FAIL_WINDOW_SEC);
  if (fails >= 3) {
    const until = Date.now() + 5 * 3_600_000;
    await recordStrike('ip', ip, 'auth-failures', 5).catch(() => {});
    await mirrorToRedis('ip', ip, until);
    return { blocked: true, retryAfterSec: 5 * 3600 };
  }
  return { blocked: false, retryAfterSec: 0 };
}

/** Success resets the IP failure counter (no success, no reset). */
export async function recordIpSuccess(ip: string): Promise<void> {
  await safeSetJSON(`${IP_FAIL_PREFIX}${ip}`, '0', 60);
}

export async function unblock(subjectType: string, subjectValue: string): Promise<void> {
  await clearBlock(subjectType, subjectValue).catch(() => {});
  await safeSetJSON(`${REDIS_PREFIX}${subjectType}:${subjectValue}`, '0', 1);
}
