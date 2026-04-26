/**
 * Eatalyft Redis — Flight Booking Cache
 *
 * GDS calls cost $0.02–$0.08 each — cache hit-rate target: >70%.
 * Hold expiry MUST be enforced via the BullMQ flights:holdexpiry queue.
 */

import { getRedis } from "../client";
import { buildKey } from "../keys";
import { safeGetJSON, safeSetJSON, withCache, atomicIncrement, delKey } from "../helpers";
import { isFlagEnabled } from "../flags";

const TTL = {
  search: 180,
  fareRules: 3_600,
  popular: 86_400,
  airports: 604_800, // 7 days
  alerts: 86_400 * 30,
  hold: 900,
} as const;

const enabled = () => isFlagEnabled("flightBooking");

// ─────────────────────────────────────────────────────────────────────────────
// 1. Flight search results (with hit/miss instrumentation)
// ─────────────────────────────────────────────────────────────────────────────

export interface FlightOffer {
  offerId: string;
  airline: string;
  flightNumber: string;
  origin: string;
  dest: string;
  departTime: number;
  arriveTime: number;
  durationMinutes: number;
  stops: number;
  priceXAF: number;
  fareCode: string;
  cabin: "economy" | "premium" | "business" | "first";
}

export interface SearchKeyParts {
  origin: string;
  dest: string;
  date: string; // YYYY-MM-DD
  cabin: string;
  pax: number;
}

function searchKey(p: SearchKeyParts): string {
  return buildKey("flights", "search", p.origin, p.dest, p.date, p.cabin, p.pax);
}

export async function getOrFetchFlightSearch(
  parts: SearchKeyParts,
  fetchFn: () => Promise<FlightOffer[]>,
): Promise<FlightOffer[]> {
  if (!enabled()) {
    await atomicIncrement(buildKey("flights", "metrics", "miss"), 86_400);
    return fetchFn();
  }
  const key = searchKey(parts);
  const cached = await safeGetJSON<FlightOffer[]>(key);
  if (cached) {
    await atomicIncrement(buildKey("flights", "metrics", "hit"), 86_400);
    return cached;
  }
  await atomicIncrement(buildKey("flights", "metrics", "miss"), 86_400);
  const fresh = await fetchFn();
  await safeSetJSON(key, fresh, TTL.search);
  return fresh;
}

export async function getFlightSearchHitRate(): Promise<{ hit: number; miss: number; rate: number }> {
  const r = getRedis();
  if (!r) return { hit: 0, miss: 0, rate: 0 };
  try {
    const [hitStr, missStr] = await Promise.all([
      r.get(buildKey("flights", "metrics", "hit")),
      r.get(buildKey("flights", "metrics", "miss")),
    ]);
    const hit = hitStr ? Number(hitStr) : 0;
    const miss = missStr ? Number(missStr) : 0;
    const total = hit + miss;
    return { hit, miss, rate: total === 0 ? 0 : hit / total };
  } catch {
    return { hit: 0, miss: 0, rate: 0 };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Fare rules
// ─────────────────────────────────────────────────────────────────────────────

export interface FareRules {
  fareCode: string;
  baggage: { included: boolean; pieces?: number; weightKg?: number };
  changes: { allowed: boolean; feeXAF?: number };
  refunds: { allowed: boolean; feeXAF?: number };
}

export async function getOrFetchFareRules(
  fareCode: string,
  fetchFn: () => Promise<FareRules>,
): Promise<FareRules> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("flights", "farerules", fareCode), TTL.fareRules, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Popular routes (homepage)
// ─────────────────────────────────────────────────────────────────────────────

export interface PopularRoute {
  origin: string;
  dest: string;
  averagePriceXAF: number;
  searchCount: number;
}

export async function setPopularRoutes(originCity: string, routes: PopularRoute[]): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("flights", "popular", originCity), routes, TTL.popular);
}

export async function getPopularRoutes(originCity: string): Promise<PopularRoute[]> {
  if (!enabled()) return [];
  return (await safeGetJSON<PopularRoute[]>(buildKey("flights", "popular", originCity))) ?? [];
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Airport autocomplete
// ─────────────────────────────────────────────────────────────────────────────

export interface AirportEntry {
  iata: string;
  name: string;
  city: string;
  country: string;
}

export async function setAirportPrefix(prefix: string, results: AirportEntry[]): Promise<void> {
  await safeSetJSON(buildKey("flights", "airports", prefix.toLowerCase()), results, TTL.airports);
}

export async function getAirportPrefix(prefix: string): Promise<AirportEntry[] | null> {
  return safeGetJSON<AirportEntry[]>(buildKey("flights", "airports", prefix.toLowerCase()));
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Price alert subscriptions
// ─────────────────────────────────────────────────────────────────────────────

export interface PriceAlert {
  userId: string;
  origin: string;
  dest: string;
  thresholdXAF: number;
  createdAt: number;
}

export async function setPriceAlert(alert: PriceAlert): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("flights", "alerts", alert.userId, alert.origin, alert.dest), alert, TTL.alerts);
}

export async function getPriceAlert(userId: string, origin: string, dest: string): Promise<PriceAlert | null> {
  if (!enabled()) return null;
  return safeGetJSON<PriceAlert>(buildKey("flights", "alerts", userId, origin, dest));
}

export async function deletePriceAlert(userId: string, origin: string, dest: string): Promise<void> {
  await delKey(buildKey("flights", "alerts", userId, origin, dest));
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Booking hold (PNR reserved but not ticketed)
// ─────────────────────────────────────────────────────────────────────────────

export interface BookingHold {
  holdId: string;
  pnr: string;
  gdsProvider: string;
  offerId: string;
  passengerIds: string[];
  totalXAF: number;
  expiresAt: number;
}

export async function setBookingHold(hold: BookingHold): Promise<void> {
  if (!enabled()) return;
  const ttl = Math.max(60, Math.floor((hold.expiresAt - Date.now()) / 1000));
  await safeSetJSON(buildKey("flights", "hold", hold.holdId), hold, Math.min(ttl, TTL.hold));
}

export async function getBookingHold(holdId: string): Promise<BookingHold | null> {
  if (!enabled()) return null;
  return safeGetJSON<BookingHold>(buildKey("flights", "hold", holdId));
}

export async function clearBookingHold(holdId: string): Promise<void> {
  await delKey(buildKey("flights", "hold", holdId));
}
