/**
 * Eatalyft Redis — Ride-Hailing Cache
 *
 * NEVER cache: payment processing, trip completion, earnings settlement.
 */

import { getRedis } from "../client";
import { buildKey } from "../keys";
import { safeGetJSON, safeSetJSON, withCache, atomicIncrement, delKey } from "../helpers";
import { isFlagEnabled } from "../flags";

const TTL = {
  availablePool: 10,
  fareEstimate: 120,
  surge: 60,
  trip: 3600,
  driverStatus: 30,
  corpDaily: 86_400,
} as const;

const enabled = () => isFlagEnabled("rideHailing");

// ─────────────────────────────────────────────────────────────────────────────
// 1. Available driver pool per zone (ZSET by score = freshness/availability)
// ─────────────────────────────────────────────────────────────────────────────

export const availablePool = {
  async upsert(zoneId: string, driverId: string, score: number = Date.now()): Promise<void> {
    if (!enabled()) return;
    const r = getRedis();
    if (!r) return;
    const key = buildKey("rides", "available", zoneId);
    try {
      await r.zadd(key, score, driverId);
      await r.expire(key, TTL.availablePool);
    } catch {
      /* noop */
    }
  },
  async remove(zoneId: string, driverId: string): Promise<void> {
    if (!enabled()) return;
    const r = getRedis();
    if (!r) return;
    try {
      await r.zrem(buildKey("rides", "available", zoneId), driverId);
    } catch {
      /* noop */
    }
  },
  async list(zoneId: string, limit = 20): Promise<string[]> {
    if (!enabled()) return [];
    const r = getRedis();
    if (!r) return [];
    try {
      return await r.zrevrange(buildKey("rides", "available", zoneId), 0, limit - 1);
    } catch {
      return [];
    }
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. Fare estimate
// ─────────────────────────────────────────────────────────────────────────────

export interface FareEstimate {
  baseXAF: number;
  perKmXAF: number;
  totalXAF: number;
  currency: "XAF";
  vehicleType: string;
  surgeMultiplier?: number;
  computedAt: number;
}

export async function getOrComputeFare(
  originHash: string,
  destHash: string,
  vehicleType: string,
  fetchFn: () => Promise<FareEstimate>,
): Promise<FareEstimate> {
  if (!enabled()) return fetchFn();
  return withCache(
    buildKey("rides", "fare", originHash, destHash, vehicleType),
    TTL.fareEstimate,
    fetchFn,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Surge multiplier per zone
// ─────────────────────────────────────────────────────────────────────────────

export async function setSurge(zoneId: string, multiplier: number): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("rides", "surge", zoneId), { multiplier, at: Date.now() }, TTL.surge);
}

export async function getSurge(zoneId: string): Promise<number> {
  if (!enabled()) return 1;
  const data = await safeGetJSON<{ multiplier: number }>(buildKey("rides", "surge", zoneId));
  return data?.multiplier ?? 1;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Active trip state
// ─────────────────────────────────────────────────────────────────────────────

export interface ActiveTrip {
  tripId: string;
  driverId: string;
  customerId: string;
  status: "requested" | "accepted" | "en_route" | "arrived" | "in_progress" | "completed" | "cancelled";
  pickup: { lat: number; lng: number; address?: string };
  dropoff: { lat: number; lng: number; address?: string };
  startTime: number;
  vehicleType: string;
  fareXAF?: number;
}

export async function setActiveTrip(trip: ActiveTrip): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("rides", "trip", trip.tripId), trip, TTL.trip);
}

export async function getActiveTrip(tripId: string): Promise<ActiveTrip | null> {
  if (!enabled()) return null;
  return safeGetJSON<ActiveTrip>(buildKey("rides", "trip", tripId));
}

export async function clearActiveTrip(tripId: string): Promise<void> {
  if (!enabled()) return;
  await delKey(buildKey("rides", "trip", tripId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Driver status
// ─────────────────────────────────────────────────────────────────────────────

export type DriverStatus = "available" | "on_trip" | "offline";

export async function setDriverStatus(driverId: string, status: DriverStatus): Promise<void> {
  if (!enabled()) return;
  const r = getRedis();
  if (!r) return;
  try {
    await r.set(buildKey("rides", "driver", driverId, "status"), status, "EX", TTL.driverStatus);
  } catch {
    /* noop */
  }
}

export async function getDriverStatus(driverId: string): Promise<DriverStatus | null> {
  if (!enabled()) return null;
  const r = getRedis();
  if (!r) return null;
  try {
    const v = await r.get(buildKey("rides", "driver", driverId, "status"));
    return (v as DriverStatus) ?? null;
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Corporate daily ride budget
// ─────────────────────────────────────────────────────────────────────────────

function todayString(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export async function incrementCorpDaily(accountId: string, amountXAF: number): Promise<number> {
  if (!enabled()) return 0;
  return atomicIncrement(buildKey("rides", "corp", accountId, "daily", todayString()), TTL.corpDaily, amountXAF);
}

export async function getCorpDailyTotal(accountId: string): Promise<number> {
  if (!enabled()) return 0;
  const r = getRedis();
  if (!r) return 0;
  try {
    const v = await r.get(buildKey("rides", "corp", accountId, "daily", todayString()));
    return v ? Number(v) : 0;
  } catch {
    return 0;
  }
}
