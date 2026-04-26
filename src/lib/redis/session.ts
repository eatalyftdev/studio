/**
 * Eatalyft Redis — Session, OTP & Token Cache
 *
 * Wraps user sessions, refresh tokens, OTP codes, and JWT blacklisting.
 * All values are JSON-serialised. Tokens are hashed before being used as
 * key segments (so the raw token never appears in Redis logs).
 */

import { createHash } from "crypto";
import { getRedis } from "./client";
import { buildKey } from "./keys";
import { safeGetJSON, safeSetJSON, delKey } from "./helpers";

export interface SessionData {
  userId: string;
  role?: string;
  email?: string;
  createdAt: number;
  lastSeenAt: number;
  ip?: string;
  userAgent?: string;
  [k: string]: unknown;
}

const DEFAULTS = {
  sessionTtl: 86_400, // 24h
  otpTtl: 300, // 5min
  refreshTtl: 604_800, // 7 days
} as const;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex").slice(0, 32);
}

// ─────────────────────────────────────────────────────────────────────────────
// Sessions
// ─────────────────────────────────────────────────────────────────────────────

export async function setSession(
  userId: string,
  data: SessionData,
  ttlSeconds: number = DEFAULTS.sessionTtl,
): Promise<boolean> {
  return safeSetJSON(buildKey("auth", "session", userId), data, ttlSeconds);
}

export async function getSession(userId: string): Promise<SessionData | null> {
  return safeGetJSON<SessionData>(buildKey("auth", "session", userId));
}

export async function touchSession(userId: string, ttlSeconds: number = DEFAULTS.sessionTtl): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  try {
    const ok = await r.expire(buildKey("auth", "session", userId), ttlSeconds);
    return ok === 1;
  } catch {
    return false;
  }
}

export async function deleteSession(userId: string): Promise<boolean> {
  return (await delKey(buildKey("auth", "session", userId))) > 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// OTP
// ─────────────────────────────────────────────────────────────────────────────

export async function setOTP(
  phone: string,
  code: string,
  ttlSeconds: number = DEFAULTS.otpTtl,
): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  try {
    await r.set(buildKey("auth", "otp", phone), code, "EX", ttlSeconds);
    return true;
  } catch {
    return false;
  }
}

export async function getOTP(phone: string): Promise<string | null> {
  const r = getRedis();
  if (!r) return null;
  try {
    return await r.get(buildKey("auth", "otp", phone));
  } catch {
    return null;
  }
}

export async function consumeOTP(phone: string, expected: string): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  const key = buildKey("auth", "otp", phone);
  try {
    const stored = await r.get(key);
    if (stored === expected) {
      await r.del(key);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Refresh tokens
// ─────────────────────────────────────────────────────────────────────────────

export async function setRefreshToken(
  userId: string,
  token: string,
  ttlSeconds: number = DEFAULTS.refreshTtl,
): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  try {
    await r.set(buildKey("auth", "refresh", userId), hashToken(token), "EX", ttlSeconds);
    return true;
  } catch {
    return false;
  }
}

export async function verifyRefreshToken(userId: string, token: string): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  try {
    const stored = await r.get(buildKey("auth", "refresh", userId));
    return stored === hashToken(token);
  } catch {
    return false;
  }
}

export async function revokeRefreshToken(userId: string): Promise<boolean> {
  return (await delKey(buildKey("auth", "refresh", userId))) > 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// Token blacklist
// ─────────────────────────────────────────────────────────────────────────────

export async function blacklistToken(token: string, ttlSeconds: number): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  try {
    await r.set(buildKey("auth", "blacklist", hashToken(token)), "1", "EX", ttlSeconds);
    return true;
  } catch {
    return false;
  }
}

export async function isTokenBlacklisted(token: string): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  try {
    const v = await r.get(buildKey("auth", "blacklist", hashToken(token)));
    return v !== null;
  } catch {
    return false;
  }
}
