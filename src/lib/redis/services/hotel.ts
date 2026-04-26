/**
 * Eatalyft Redis — Hotel Booking Cache
 */

import { getRedis } from "../client";
import { buildKey } from "../keys";
import { safeGetJSON, safeSetJSON, withCache, delKey } from "../helpers";
import { isFlagEnabled } from "../flags";

const TTL = {
  listings: 1_800,
  detail: 3_600,
  availability: 120,
  search: 180,
  favourites: 86_400,
  corpRates: 86_400,
} as const;

const enabled = () => isFlagEnabled("hotelBooking");

export type HotelSortMode = "popular" | "price_asc" | "price_desc" | "rating" | "distance";

// ─────────────────────────────────────────────────────────────────────────────
// 1. Hotel listings per city (paginated)
// ─────────────────────────────────────────────────────────────────────────────

export interface HotelListing {
  hotelId: string;
  name: string;
  starRating: number;
  thumbnailUrl?: string;
  priceFromXAF: number;
  rating: number;
  reviewCount: number;
}

export async function getOrFetchListings(
  cityId: string,
  sortMode: HotelSortMode,
  page: number,
  fetchFn: () => Promise<HotelListing[]>,
): Promise<HotelListing[]> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("hotel", "listings", cityId, sortMode, page), TTL.listings, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Hotel detail
// ─────────────────────────────────────────────────────────────────────────────

export interface HotelDetail {
  hotelId: string;
  name: string;
  description: string;
  amenities: string[];
  photos: string[];
  policies: { checkIn: string; checkOut: string; cancellation: string };
  rooms: Array<{ roomTypeId: string; name: string; capacity: number; basePriceXAF: number }>;
  address: { line1: string; city: string; lat: number; lng: number };
}

export async function getOrFetchDetail(
  hotelId: string,
  fetchFn: () => Promise<HotelDetail>,
): Promise<HotelDetail> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("hotel", "detail", hotelId), TTL.detail, fetchFn);
}

export async function invalidateDetail(hotelId: string): Promise<void> {
  await delKey(buildKey("hotel", "detail", hotelId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Room availability + pricing per date range
// ─────────────────────────────────────────────────────────────────────────────

export interface AvailabilityByRoom {
  roomTypeId: string;
  available: number;
  pricePerNightXAF: number;
}

export interface AvailabilityResult {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  rooms: AvailabilityByRoom[];
}

export async function getOrFetchAvailability(
  hotelId: string,
  checkIn: string,
  checkOut: string,
  fetchFn: () => Promise<AvailabilityResult>,
): Promise<AvailabilityResult> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("hotel", "availability", hotelId, checkIn, checkOut), TTL.availability, fetchFn);
}

export async function invalidateAvailability(hotelId: string): Promise<number> {
  // Pattern delete handled by invalidation.ts via SCAN — exposed convenience.
  const r = getRedis();
  if (!r) return 0;
  const pattern = buildKey("hotel", "availability", hotelId) + ":*";
  let cursor = "0";
  let deleted = 0;
  try {
    do {
      const [next, keys] = await r.scan(cursor, "MATCH", pattern, "COUNT", 100);
      cursor = next;
      if (keys.length > 0) deleted += await r.del(...keys);
    } while (cursor !== "0");
  } catch {
    /* noop */
  }
  return deleted;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Search results cache
// ─────────────────────────────────────────────────────────────────────────────

export async function getOrFetchSearch<T>(
  cityId: string,
  checkIn: string,
  checkOut: string,
  guests: number,
  fetchFn: () => Promise<T>,
): Promise<T> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("hotel", "search", cityId, checkIn, checkOut, guests), TTL.search, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Favourites
// ─────────────────────────────────────────────────────────────────────────────

export async function setFavourites(userId: string, hotelIds: string[]): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("hotel", "favourites", userId), hotelIds, TTL.favourites);
}

export async function getFavourites(userId: string): Promise<string[]> {
  if (!enabled()) return [];
  return (await safeGetJSON<string[]>(buildKey("hotel", "favourites", userId))) ?? [];
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Corporate negotiated rates
// ─────────────────────────────────────────────────────────────────────────────

export interface CorpRate {
  accountId: string;
  hotelId: string;
  discountPct: number;
  contractedPriceXAF?: number;
  validUntil: number;
}

export async function setCorpRate(rate: CorpRate): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("hotel", "corprates", rate.accountId, rate.hotelId), rate, TTL.corpRates);
}

export async function getCorpRate(accountId: string, hotelId: string): Promise<CorpRate | null> {
  if (!enabled()) return null;
  return safeGetJSON<CorpRate>(buildKey("hotel", "corprates", accountId, hotelId));
}
