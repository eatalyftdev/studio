/**
 * Eatalyft Redis — Grocery & Pharmacy Cache
 */

import { getRedis } from "../client";
import { buildKey } from "../keys";
import { safeGetJSON, safeSetJSON, withCache, mGetCached, delKey } from "../helpers";
import { isFlagEnabled } from "../flags";

const TTL = {
  catalogue: 300,
  stock: 60,
  stores: 600,
  prescription: 3_600,
  cart: 86_400,
  promotions: 300,
} as const;

const enabled = () => isFlagEnabled("groceryPharmacy");

// ─────────────────────────────────────────────────────────────────────────────
// 1. Product catalogue (paginated)
// ─────────────────────────────────────────────────────────────────────────────

export interface CatalogueProduct {
  productId: string;
  name: string;
  priceXAF: number;
  unit: string;
  imageUrl?: string;
  inStock: boolean;
}

export interface CataloguePage {
  storeId: string;
  categoryId: string;
  page: number;
  pageSize: number;
  total: number;
  products: CatalogueProduct[];
}

export async function getOrFetchCatalogue(
  storeId: string,
  categoryId: string,
  page: number,
  fetchFn: () => Promise<CataloguePage>,
): Promise<CataloguePage> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("grocery", "catalogue", storeId, categoryId, page), TTL.catalogue, fetchFn);
}

export async function invalidateCataloguePage(storeId: string, categoryId: string, page: number): Promise<void> {
  await delKey(buildKey("grocery", "catalogue", storeId, categoryId, page));
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Stock status (high read, frequent change)
// ─────────────────────────────────────────────────────────────────────────────

export async function setStock(storeId: string, productId: string, qty: number): Promise<void> {
  if (!enabled()) return;
  const r = getRedis();
  if (!r) return;
  try {
    await r.set(buildKey("grocery", "stock", storeId, productId), String(qty), "EX", TTL.stock);
  } catch {
    /* noop */
  }
}

export async function getStock(storeId: string, productId: string): Promise<number | null> {
  if (!enabled()) return null;
  const r = getRedis();
  if (!r) return null;
  try {
    const v = await r.get(buildKey("grocery", "stock", storeId, productId));
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
}

export async function getStockBatch(
  storeId: string,
  productIds: string[],
): Promise<Record<string, number | null>> {
  if (!enabled() || productIds.length === 0) {
    return Object.fromEntries(productIds.map((id) => [id, null]));
  }
  const keys = productIds.map((id) => buildKey("grocery", "stock", storeId, id));
  const values = await mGetCached<string>(keys);
  return Object.fromEntries(
    productIds.map((id, i) => [id, values[i] === null ? null : Number(values[i])]),
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Store list per zone
// ─────────────────────────────────────────────────────────────────────────────

export interface StoreSummary {
  storeId: string;
  name: string;
  type: "grocery" | "pharmacy" | "convenience";
  isOpen: boolean;
  rating?: number;
  deliveryFeeXAF?: number;
}

export async function getOrFetchStores(
  zoneId: string,
  fetchFn: () => Promise<StoreSummary[]>,
): Promise<StoreSummary[]> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("grocery", "stores", zoneId), TTL.stores, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Pharmacy prescription validation
// ─────────────────────────────────────────────────────────────────────────────

export type PrescriptionStatus = "pending" | "approved" | "rejected" | "needs_info";

export async function setPrescriptionStatus(
  prescriptionId: string,
  status: PrescriptionStatus,
  reviewerId?: string,
): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(
    buildKey("pharmacy", "prescription", prescriptionId),
    { status, reviewerId, at: Date.now() },
    TTL.prescription,
  );
}

export async function getPrescriptionStatus(
  prescriptionId: string,
): Promise<{ status: PrescriptionStatus; reviewerId?: string; at: number } | null> {
  if (!enabled()) return null;
  return safeGetJSON(buildKey("pharmacy", "prescription", prescriptionId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Active basket / cart
// ─────────────────────────────────────────────────────────────────────────────

export interface CartItem {
  productId: string;
  storeId: string;
  qty: number;
  unitPriceXAF: number;
}

export interface Cart {
  userId: string;
  items: CartItem[];
  updatedAt: number;
}

export async function setCart(cart: Cart): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("grocery", "cart", cart.userId), cart, TTL.cart);
}

export async function getCart(userId: string): Promise<Cart | null> {
  if (!enabled()) return null;
  return safeGetJSON<Cart>(buildKey("grocery", "cart", userId));
}

export async function clearCart(userId: string): Promise<void> {
  if (!enabled()) return;
  await delKey(buildKey("grocery", "cart", userId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Promotions / flash sales
// ─────────────────────────────────────────────────────────────────────────────

export interface Promotion {
  promoId: string;
  productIds: string[];
  discountPct: number;
  startsAt: number;
  endsAt: number;
}

export async function setPromotions(storeId: string, promos: Promotion[]): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("grocery", "promotions", storeId), promos, TTL.promotions);
}

export async function getPromotions(storeId: string): Promise<Promotion[]> {
  if (!enabled()) return [];
  return (await safeGetJSON<Promotion[]>(buildKey("grocery", "promotions", storeId))) ?? [];
}
