/**
 * Eatalyft Redis — Food Delivery Cache
 */

import { getRedis } from "../client";
import { buildKey } from "../keys";
import { safeGetJSON, safeSetJSON, withCache, mGetCached, delKey } from "../helpers";
import { isFlagEnabled } from "../flags";

const TTL = {
  menu: 900,
  restaurants: 120,
  status: 60,
  prepTime: 300,
  order: 7_200,
  riders: 15,
  featured: 3_600,
  recentOrders: 2_592_000, // 30 days
} as const;

const enabled = () => isFlagEnabled("foodDelivery");

export type SortMode = "popular" | "nearby" | "fast" | "new";

// ─────────────────────────────────────────────────────────────────────────────
// 1. Restaurant menu
// ─────────────────────────────────────────────────────────────────────────────

export interface RestaurantMenu {
  restaurantId: string;
  categories: Array<{
    categoryId: string;
    name: string;
    items: Array<{ itemId: string; name: string; priceXAF: number; available: boolean }>;
  }>;
  updatedAt: number;
}

export async function getOrFetchMenu(
  restaurantId: string,
  fetchFn: () => Promise<RestaurantMenu>,
): Promise<RestaurantMenu> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("food", "menu", restaurantId), TTL.menu, fetchFn);
}

export async function invalidateMenu(restaurantId: string): Promise<void> {
  await delKey(buildKey("food", "menu", restaurantId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Restaurant list per zone (homepage feed)
// ─────────────────────────────────────────────────────────────────────────────

export interface RestaurantSummary {
  restaurantId: string;
  name: string;
  rating: number;
  prepTimeMin: number;
  deliveryFeeXAF: number;
  cuisine: string[];
  isOpen: boolean;
  bannerUrl?: string;
}

export async function getOrFetchRestaurants(
  zoneId: string,
  sortMode: SortMode,
  fetchFn: () => Promise<RestaurantSummary[]>,
): Promise<RestaurantSummary[]> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("food", "restaurants", zoneId, sortMode), TTL.restaurants, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Restaurant open/closed status
// ─────────────────────────────────────────────────────────────────────────────

export async function setRestaurantStatus(restaurantId: string, isOpen: boolean): Promise<void> {
  if (!enabled()) return;
  const r = getRedis();
  if (!r) return;
  try {
    await r.set(buildKey("food", "status", restaurantId), isOpen ? "1" : "0", "EX", TTL.status);
  } catch {
    /* noop */
  }
}

export async function getRestaurantStatus(restaurantId: string): Promise<boolean | null> {
  if (!enabled()) return null;
  const r = getRedis();
  if (!r) return null;
  try {
    const v = await r.get(buildKey("food", "status", restaurantId));
    if (v === null) return null;
    return v === "1";
  } catch {
    return null;
  }
}

export async function getRestaurantStatusBatch(
  restaurantIds: string[],
): Promise<Record<string, boolean | null>> {
  if (!enabled() || restaurantIds.length === 0) {
    return Object.fromEntries(restaurantIds.map((id) => [id, null]));
  }
  const keys = restaurantIds.map((id) => buildKey("food", "status", id));
  const values = await mGetCached<string>(keys);
  return Object.fromEntries(
    restaurantIds.map((id, i) => [id, values[i] === null ? null : values[i] === "1"]),
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Estimated prep time
// ─────────────────────────────────────────────────────────────────────────────

export async function setPrepTime(restaurantId: string, minutes: number): Promise<void> {
  if (!enabled()) return;
  const r = getRedis();
  if (!r) return;
  try {
    await r.set(buildKey("food", "preptime", restaurantId), String(minutes), "EX", TTL.prepTime);
  } catch {
    /* noop */
  }
}

export async function getPrepTime(restaurantId: string): Promise<number | null> {
  if (!enabled()) return null;
  const r = getRedis();
  if (!r) return null;
  try {
    const v = await r.get(buildKey("food", "preptime", restaurantId));
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Active order state
// ─────────────────────────────────────────────────────────────────────────────

export interface ActiveFoodOrder {
  orderId: string;
  customerId: string;
  restaurantId: string;
  status: "placed" | "accepted" | "preparing" | "ready" | "picked_up" | "delivered" | "cancelled";
  restaurantStatus?: string;
  riderId?: string;
  riderStatus?: string;
  riderLocation?: { lat: number; lng: number; at: number };
  etaMinutes?: number;
  totalXAF: number;
  createdAt: number;
}

export async function setActiveOrder(order: ActiveFoodOrder): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("food", "order", order.orderId), order, TTL.order);
}

export async function getActiveOrder(orderId: string): Promise<ActiveFoodOrder | null> {
  if (!enabled()) return null;
  return safeGetJSON<ActiveFoodOrder>(buildKey("food", "order", orderId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Riders per zone
// ─────────────────────────────────────────────────────────────────────────────

export const riders = {
  async upsert(zoneId: string, riderId: string): Promise<void> {
    if (!enabled()) return;
    const r = getRedis();
    if (!r) return;
    const key = buildKey("food", "riders", zoneId);
    try {
      await r.zadd(key, Date.now(), riderId);
      await r.expire(key, TTL.riders);
    } catch {
      /* noop */
    }
  },
  async list(zoneId: string, limit = 20): Promise<string[]> {
    if (!enabled()) return [];
    const r = getRedis();
    if (!r) return [];
    try {
      return await r.zrevrange(buildKey("food", "riders", zoneId), 0, limit - 1);
    } catch {
      return [];
    }
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 7. Featured restaurants (curated)
// ─────────────────────────────────────────────────────────────────────────────

export async function getOrFetchFeatured(
  zoneId: string,
  fetchFn: () => Promise<RestaurantSummary[]>,
): Promise<RestaurantSummary[]> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("food", "featured", zoneId), TTL.featured, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. User recent orders (for reorder)
// ─────────────────────────────────────────────────────────────────────────────

export interface RecentOrderEntry {
  orderId: string;
  restaurantId: string;
  restaurantName: string;
  totalXAF: number;
  placedAt: number;
}

export async function pushRecentOrder(userId: string, entry: RecentOrderEntry): Promise<void> {
  if (!enabled()) return;
  const r = getRedis();
  if (!r) return;
  const key = buildKey("food", "recentorders", userId);
  try {
    await r.lpush(key, JSON.stringify(entry));
    await r.ltrim(key, 0, 49); // keep most recent 50
    await r.expire(key, TTL.recentOrders);
  } catch {
    /* noop */
  }
}

export async function getRecentOrders(userId: string, limit = 20): Promise<RecentOrderEntry[]> {
  if (!enabled()) return [];
  const r = getRedis();
  if (!r) return [];
  try {
    const raw = await r.lrange(buildKey("food", "recentorders", userId), 0, limit - 1);
    return raw
      .map((j) => {
        try {
          return JSON.parse(j) as RecentOrderEntry;
        } catch {
          return null;
        }
      })
      .filter((v): v is RecentOrderEntry => v !== null);
  } catch {
    return [];
  }
}
