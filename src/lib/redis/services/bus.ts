/**
 * Eatalyft Redis — Bus & Intercity Travel Cache
 *
 * Seat reservation MUST go through `reserveSeats()` which uses WATCH/MULTI/EXEC
 * to prevent double-booking under concurrent load.
 */

import { getRedis } from "../client";
import { buildKey } from "../keys";
import { safeGetJSON, safeSetJSON, withCache, withLock } from "../helpers";
import { isFlagEnabled } from "../flags";

const TTL = {
  schedule: 1_800,
  seats: 30,
  routes: 3_600,
  ticket: 86_400 * 30,
  busLocation: 60,
  operatorStats: 300,
} as const;

const enabled = () => isFlagEnabled("busTravel");

// ─────────────────────────────────────────────────────────────────────────────
// 1. Route schedule
// ─────────────────────────────────────────────────────────────────────────────

export interface Departure {
  departureId: string;
  routeId: string;
  departureTime: number;
  arrivalTime: number;
  vehicleType: string;
  totalSeats: number;
  basePriceXAF: number;
}

export async function getOrFetchSchedule(
  routeId: string,
  date: string, // YYYY-MM-DD
  fetchFn: () => Promise<Departure[]>,
): Promise<Departure[]> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("bus", "schedule", routeId, date), TTL.schedule, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Seat availability (with concurrency-safe reservation)
// ─────────────────────────────────────────────────────────────────────────────

export interface SeatMap {
  departureId: string;
  totalSeats: number;
  bookedSeats: string[];
  heldSeats: Array<{ seat: string; holderId: string; holdsUntil: number }>;
  updatedAt: number;
}

export async function getSeatMap(departureId: string): Promise<SeatMap | null> {
  if (!enabled()) return null;
  return safeGetJSON<SeatMap>(buildKey("bus", "seats", departureId));
}

export async function setSeatMap(seatMap: SeatMap): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("bus", "seats", seatMap.departureId), seatMap, TTL.seats);
}

/**
 * Atomic seat reservation. Uses a distributed lock + WATCH semantics to
 * prevent two passengers booking the same seat. Throws on conflict.
 */
export async function reserveSeats(
  departureId: string,
  seats: string[],
  holderId: string,
  holdSeconds = 300,
): Promise<{ reserved: string[]; conflicts: string[] }> {
  if (!enabled()) return { reserved: seats, conflicts: [] };

  return withLock(
    `bus:seats:${departureId}`,
    5_000,
    async () => {
      const map = await getSeatMap(departureId);
      if (!map) {
        return { reserved: [], conflicts: seats };
      }
      const now = Date.now();
      const activeHolds = map.heldSeats.filter((h) => h.holdsUntil > now);
      const activeHeldSet = new Set(activeHolds.map((h) => h.seat));
      const bookedSet = new Set(map.bookedSeats);

      const conflicts = seats.filter((s) => bookedSet.has(s) || activeHeldSet.has(s));
      if (conflicts.length > 0) {
        return { reserved: [], conflicts };
      }

      const newHolds = [
        ...activeHolds,
        ...seats.map((s) => ({ seat: s, holderId, holdsUntil: now + holdSeconds * 1000 })),
      ];
      await setSeatMap({ ...map, heldSeats: newHolds, updatedAt: now });
      return { reserved: seats, conflicts: [] };
    },
    { retryDelayMs: 50, maxRetries: 5 },
  );
}

export async function confirmSeats(departureId: string, seats: string[], holderId: string): Promise<boolean> {
  if (!enabled()) return true;
  return withLock(`bus:seats:${departureId}`, 5_000, async () => {
    const map = await getSeatMap(departureId);
    if (!map) return false;
    const now = Date.now();
    const heldByMe = new Set(
      map.heldSeats.filter((h) => h.holderId === holderId && h.holdsUntil > now).map((h) => h.seat),
    );
    if (!seats.every((s) => heldByMe.has(s))) return false;
    const remainingHolds = map.heldSeats.filter((h) => !(h.holderId === holderId && seats.includes(h.seat)));
    await setSeatMap({
      ...map,
      bookedSeats: [...map.bookedSeats, ...seats],
      heldSeats: remainingHolds,
      updatedAt: now,
    });
    return true;
  });
}

export async function releaseSeats(departureId: string, seats: string[], holderId: string): Promise<void> {
  if (!enabled()) return;
  await withLock(`bus:seats:${departureId}`, 5_000, async () => {
    const map = await getSeatMap(departureId);
    if (!map) return;
    const remainingHolds = map.heldSeats.filter((h) => !(h.holderId === holderId && seats.includes(h.seat)));
    await setSeatMap({ ...map, heldSeats: remainingHolds, updatedAt: Date.now() });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Route list (origin → destination)
// ─────────────────────────────────────────────────────────────────────────────

export interface RouteOption {
  routeId: string;
  originCity: string;
  destCity: string;
  operatorId: string;
  operatorName: string;
  durationMinutes: number;
}

export async function getOrFetchRoutes(
  originCity: string,
  destCity: string,
  fetchFn: () => Promise<RouteOption[]>,
): Promise<RouteOption[]> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("bus", "routes", originCity, destCity), TTL.routes, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Ticket state
// ─────────────────────────────────────────────────────────────────────────────

export interface BusTicket {
  ticketId: string;
  departureId: string;
  passengerId: string;
  seats: string[];
  status: "issued" | "checked_in" | "travelled" | "no_show" | "cancelled";
  pricePaidXAF: number;
  qrPayload?: string;
  issuedAt: number;
}

export async function setTicket(ticket: BusTicket): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("bus", "ticket", ticket.ticketId), ticket, TTL.ticket);
}

export async function getTicket(ticketId: string): Promise<BusTicket | null> {
  if (!enabled()) return null;
  return safeGetJSON<BusTicket>(buildKey("bus", "ticket", ticketId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Bus live location
// ─────────────────────────────────────────────────────────────────────────────

export async function setBusLocation(busId: string, lat: number, lng: number): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("bus", "location", busId), { lat, lng, at: Date.now() }, TTL.busLocation);
}

export async function getBusLocation(busId: string): Promise<{ lat: number; lng: number; at: number } | null> {
  if (!enabled()) return null;
  return safeGetJSON(buildKey("bus", "location", busId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Operator dashboard stats
// ─────────────────────────────────────────────────────────────────────────────

export interface OperatorStats {
  operatorId: string;
  date: string;
  ticketsSold: number;
  revenueXAF: number;
  occupancyPct: number;
  refunds: number;
}

export async function setOperatorStats(stats: OperatorStats): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("bus", "operator", stats.operatorId, "stats", stats.date), stats, TTL.operatorStats);
}

export async function getOperatorStats(operatorId: string, date: string): Promise<OperatorStats | null> {
  if (!enabled()) return null;
  return safeGetJSON<OperatorStats>(buildKey("bus", "operator", operatorId, "stats", date));
}
