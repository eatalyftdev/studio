/**
 * Eatalyft Redis — Home Services (Handymen) Cache
 */

import { getRedis } from "../client";
import { buildKey } from "../keys";
import { safeGetJSON, safeSetJSON, withCache, delKey } from "../helpers";
import { isFlagEnabled } from "../flags";

const TTL = {
  available: 60,
  profile: 1_800,
  catalogue: 3_600,
  booking: 86_400 * 3,
  schedule: 3_600,
  coverage: 86_400,
} as const;

const enabled = () => isFlagEnabled("homeServices");

// ─────────────────────────────────────────────────────────────────────────────
// 1. Available providers per category per zone
// ─────────────────────────────────────────────────────────────────────────────

export const availability = {
  async upsert(categoryId: string, zoneId: string, providerId: string): Promise<void> {
    if (!enabled()) return;
    const r = getRedis();
    if (!r) return;
    const key = buildKey("homeservices", "available", categoryId, zoneId);
    try {
      await r.zadd(key, Date.now(), providerId);
      await r.expire(key, TTL.available);
    } catch {
      /* noop */
    }
  },
  async list(categoryId: string, zoneId: string, limit = 20): Promise<string[]> {
    if (!enabled()) return [];
    const r = getRedis();
    if (!r) return [];
    try {
      return await r.zrevrange(buildKey("homeservices", "available", categoryId, zoneId), 0, limit - 1);
    } catch {
      return [];
    }
  },
  async remove(categoryId: string, zoneId: string, providerId: string): Promise<void> {
    if (!enabled()) return;
    const r = getRedis();
    if (!r) return;
    try {
      await r.zrem(buildKey("homeservices", "available", categoryId, zoneId), providerId);
    } catch {
      /* noop */
    }
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. Provider profile + ratings
// ─────────────────────────────────────────────────────────────────────────────

export interface ProviderProfile {
  providerId: string;
  displayName: string;
  bio?: string;
  avatarUrl?: string;
  categories: string[];
  rating: number;
  jobsCompleted: number;
  isVerified: boolean;
  hourlyRateXAF?: number;
}

export async function getOrFetchProviderProfile(
  providerId: string,
  fetchFn: () => Promise<ProviderProfile>,
): Promise<ProviderProfile> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("homeservices", "provider", providerId, "profile"), TTL.profile, fetchFn);
}

export async function invalidateProviderProfile(providerId: string): Promise<void> {
  await delKey(buildKey("homeservices", "provider", providerId, "profile"));
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Service catalogue + pricing
// ─────────────────────────────────────────────────────────────────────────────

export interface CatalogueItem {
  serviceId: string;
  name: string;
  basePriceXAF: number;
  unit: "fixed" | "per_hour" | "per_unit";
  estimatedDurationMin?: number;
}

export async function getOrFetchCatalogue(
  categoryId: string,
  fetchFn: () => Promise<CatalogueItem[]>,
): Promise<CatalogueItem[]> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("homeservices", "catalogue", categoryId), TTL.catalogue, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Active booking state
// ─────────────────────────────────────────────────────────────────────────────

export interface HomeServiceBooking {
  bookingId: string;
  customerId: string;
  providerId?: string;
  categoryId: string;
  serviceId: string;
  status: "requested" | "matched" | "scheduled" | "in_progress" | "completed" | "cancelled";
  scheduledFor: number;
  address: { line1: string; lat: number; lng: number };
  totalXAF?: number;
}

export async function setBooking(b: HomeServiceBooking): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("homeservices", "booking", b.bookingId), b, TTL.booking);
}

export async function getBooking(bookingId: string): Promise<HomeServiceBooking | null> {
  if (!enabled()) return null;
  return safeGetJSON<HomeServiceBooking>(buildKey("homeservices", "booking", bookingId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Provider schedule
// ─────────────────────────────────────────────────────────────────────────────

export interface DaySchedule {
  providerId: string;
  date: string; // YYYY-MM-DD
  freeSlots: Array<{ from: number; to: number }>;
}

export async function setSchedule(s: DaySchedule): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("homeservices", "schedule", s.providerId, s.date), s, TTL.schedule);
}

export async function getSchedule(providerId: string, date: string): Promise<DaySchedule | null> {
  if (!enabled()) return null;
  return safeGetJSON<DaySchedule>(buildKey("homeservices", "schedule", providerId, date));
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Zone coverage map
// ─────────────────────────────────────────────────────────────────────────────

export async function setZoneCoverage(zoneId: string, providerIds: string[]): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("homeservices", "coverage", zoneId), providerIds, TTL.coverage);
}

export async function getZoneCoverage(zoneId: string): Promise<string[]> {
  if (!enabled()) return [];
  return (await safeGetJSON<string[]>(buildKey("homeservices", "coverage", zoneId))) ?? [];
}
