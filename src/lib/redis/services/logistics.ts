/**
 * Eatalyft Redis — Parcel & B2B Logistics Cache
 */

import { getRedis } from "../client";
import { buildKey } from "../keys";
import { safeGetJSON, safeSetJSON, withCache, atomicIncrement, delKey } from "../helpers";
import { isFlagEnabled } from "../flags";

const TTL = {
  feeEstimate: 300,
  parcel: 86_400 * 7,
  couriers: 15,
  b2bDaily: 86_400,
  routeBatch: 1_800,
} as const;

const enabled = () => isFlagEnabled("logistics");

// ─────────────────────────────────────────────────────────────────────────────
// 1. Delivery fee estimate
// ─────────────────────────────────────────────────────────────────────────────

export interface ParcelFeeEstimate {
  totalXAF: number;
  baseFareXAF: number;
  distanceFareXAF: number;
  weightBand: string;
  fromZone: string;
  toZone: string;
}

export async function getOrComputeParcelFee(
  fromZone: string,
  toZone: string,
  weightBand: string,
  fetchFn: () => Promise<ParcelFeeEstimate>,
): Promise<ParcelFeeEstimate> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("logistics", "fee", fromZone, toZone, weightBand), TTL.feeEstimate, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Parcel tracking state
// ─────────────────────────────────────────────────────────────────────────────

export interface ParcelTrackingState {
  trackingId: string;
  status: string;
  driverId?: string;
  lastLocation?: { lat: number; lng: number; at: number };
  etaMinutes?: number;
  events: Array<{ type: string; at: number; note?: string }>;
}

export async function setParcelState(state: ParcelTrackingState): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("logistics", "parcel", state.trackingId), state, TTL.parcel);
}

export async function getParcelState(trackingId: string): Promise<ParcelTrackingState | null> {
  if (!enabled()) return null;
  return safeGetJSON<ParcelTrackingState>(buildKey("logistics", "parcel", trackingId));
}

export async function appendParcelEvent(
  trackingId: string,
  event: { type: string; at: number; note?: string },
): Promise<void> {
  if (!enabled()) return;
  const current = await getParcelState(trackingId);
  if (!current) return;
  current.events.push(event);
  await setParcelState(current);
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Available couriers per zone
// ─────────────────────────────────────────────────────────────────────────────

export const couriers = {
  async upsert(zoneId: string, courierId: string): Promise<void> {
    if (!enabled()) return;
    const r = getRedis();
    if (!r) return;
    const key = buildKey("logistics", "couriers", zoneId);
    try {
      await r.zadd(key, Date.now(), courierId);
      await r.expire(key, TTL.couriers);
    } catch {
      /* noop */
    }
  },
  async list(zoneId: string, limit = 20): Promise<string[]> {
    if (!enabled()) return [];
    const r = getRedis();
    if (!r) return [];
    try {
      return await r.zrevrange(buildKey("logistics", "couriers", zoneId), 0, limit - 1);
    } catch {
      return [];
    }
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 4. B2B client daily order count (subscription limits)
// ─────────────────────────────────────────────────────────────────────────────

function today(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export async function incrementB2BDaily(clientId: string): Promise<number> {
  if (!enabled()) return 0;
  return atomicIncrement(buildKey("logistics", "b2b", clientId, "count", today()), TTL.b2bDaily);
}

export async function getB2BDailyCount(clientId: string): Promise<number> {
  if (!enabled()) return 0;
  const r = getRedis();
  if (!r) return 0;
  try {
    const v = await r.get(buildKey("logistics", "b2b", clientId, "count", today()));
    return v ? Number(v) : 0;
  } catch {
    return 0;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Multi-drop route plan (computed by AI engine)
// ─────────────────────────────────────────────────────────────────────────────

export interface RoutePlan {
  batchId: string;
  stops: Array<{ parcelId: string; lat: number; lng: number; sequence: number }>;
  totalDistanceKm: number;
  estimatedDurationMin: number;
  computedAt: number;
}

export async function setRoutePlan(plan: RoutePlan): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("logistics", "route", plan.batchId), plan, TTL.routeBatch);
}

export async function getRoutePlan(batchId: string): Promise<RoutePlan | null> {
  if (!enabled()) return null;
  return safeGetJSON<RoutePlan>(buildKey("logistics", "route", batchId));
}

export async function clearRoutePlan(batchId: string): Promise<void> {
  if (!enabled()) return;
  await delKey(buildKey("logistics", "route", batchId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. COD float per courier (no TTL — persists until settlement)
// ─────────────────────────────────────────────────────────────────────────────

export async function adjustCODFloat(courierId: string, deltaXAF: number): Promise<number> {
  if (!enabled()) return 0;
  const r = getRedis();
  if (!r) return 0;
  try {
    return await r.incrby(buildKey("logistics", "cod", courierId), deltaXAF);
  } catch {
    return 0;
  }
}

export async function getCODFloat(courierId: string): Promise<number> {
  if (!enabled()) return 0;
  const r = getRedis();
  if (!r) return 0;
  try {
    const v = await r.get(buildKey("logistics", "cod", courierId));
    return v ? Number(v) : 0;
  } catch {
    return 0;
  }
}

export async function settleCODFloat(courierId: string): Promise<void> {
  if (!enabled()) return;
  await delKey(buildKey("logistics", "cod", courierId));
}
