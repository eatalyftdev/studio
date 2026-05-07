/**
 * Eatalyft Redis — Nanny & Childcare Cache
 */

import { getRedis } from "../client";
import { buildKey } from "../keys";
import { safeGetJSON, safeSetJSON, withCache, atomicIncrement, delKey } from "../helpers";
import { isFlagEnabled } from "../flags";

const TTL = {
  available: 120,
  profile: 3_600,
  favourites: 86_400 * 30,
  booking: 86_400 * 7,
  subscription: 2_592_000, // 30 days
  emergency: 30,
} as const;

const enabled = () => isFlagEnabled("nannyChildcare");

export type AgeGroup = "infant" | "toddler" | "preschool" | "school_age";

// ─────────────────────────────────────────────────────────────────────────────
// 1. Available nannies per zone + age group
// ─────────────────────────────────────────────────────────────────────────────

export const available = {
  async upsert(zoneId: string, ageGroup: AgeGroup, nannyId: string): Promise<void> {
    if (!enabled()) return;
    const r = getRedis();
    if (!r) return;
    const key = buildKey("nanny", "available", zoneId, ageGroup);
    try {
      await r.zadd(key, Date.now(), nannyId);
      await r.expire(key, TTL.available);
    } catch {
      /* noop */
    }
  },
  async list(zoneId: string, ageGroup: AgeGroup, limit = 20): Promise<string[]> {
    if (!enabled()) return [];
    const r = getRedis();
    if (!r) return [];
    try {
      return await r.zrevrange(buildKey("nanny", "available", zoneId, ageGroup), 0, limit - 1);
    } catch {
      return [];
    }
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. Nanny profile
// ─────────────────────────────────────────────────────────────────────────────

export interface NannyProfile {
  nannyId: string;
  displayName: string;
  bio?: string;
  avatarUrl?: string;
  certifications: string[];
  experienceYears: number;
  ageGroups: AgeGroup[];
  rating: number;
  reviewsCount: number;
  isBackgroundChecked: boolean;
  hourlyRateXAF: number;
}

export async function getOrFetchProfile(
  nannyId: string,
  fetchFn: () => Promise<NannyProfile>,
): Promise<NannyProfile> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("nanny", "profile", nannyId), TTL.profile, fetchFn);
}

export async function invalidateProfile(nannyId: string): Promise<void> {
  await delKey(buildKey("nanny", "profile", nannyId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Family favourites
// ─────────────────────────────────────────────────────────────────────────────

export async function setFavourites(familyUserId: string, nannyIds: string[]): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("nanny", "favourites", familyUserId), nannyIds, TTL.favourites);
}

export async function getFavourites(familyUserId: string): Promise<string[]> {
  if (!enabled()) return [];
  return (await safeGetJSON<string[]>(buildKey("nanny", "favourites", familyUserId))) ?? [];
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Active booking
// ─────────────────────────────────────────────────────────────────────────────

export interface NannyBooking {
  bookingId: string;
  familyUserId: string;
  nannyId?: string;
  status: "requested" | "matched" | "in_progress" | "completed" | "cancelled";
  startsAt: number;
  endsAt: number;
  totalXAF?: number;
  notes?: string;
}

export async function setBooking(b: NannyBooking): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("nanny", "booking", b.bookingId), b, TTL.booking);
}

export async function getBooking(bookingId: string): Promise<NannyBooking | null> {
  if (!enabled()) return null;
  return safeGetJSON<NannyBooking>(buildKey("nanny", "booking", bookingId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Subscription monthly usage tracker
// ─────────────────────────────────────────────────────────────────────────────

function monthString(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function incrementSubscriptionHours(familyUserId: string, hours: number): Promise<number> {
  if (!enabled()) return 0;
  return atomicIncrement(buildKey("nanny", "sub", familyUserId, "usage", monthString()), TTL.subscription, hours);
}

export async function getSubscriptionUsage(familyUserId: string): Promise<number> {
  if (!enabled()) return 0;
  const r = getRedis();
  if (!r) return 0;
  try {
    const v = await r.get(buildKey("nanny", "sub", familyUserId, "usage", monthString()));
    return v ? Number(v) : 0;
  } catch {
    return 0;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Emergency same-day pool
// ─────────────────────────────────────────────────────────────────────────────

export const emergency = {
  async opt_in(zoneId: string, nannyId: string): Promise<void> {
    if (!enabled()) return;
    const r = getRedis();
    if (!r) return;
    const key = buildKey("nanny", "emergency", zoneId);
    try {
      await r.zadd(key, Date.now(), nannyId);
      await r.expire(key, TTL.emergency);
    } catch {
      /* noop */
    }
  },
  async list(zoneId: string, limit = 20): Promise<string[]> {
    if (!enabled()) return [];
    const r = getRedis();
    if (!r) return [];
    try {
      return await r.zrevrange(buildKey("nanny", "emergency", zoneId), 0, limit - 1);
    } catch {
      return [];
    }
  },
};
