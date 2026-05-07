/**
 * Eatalyft Redis — Vehicle & Equipment Rental Cache
 *
 * Item availability uses an optimistic-lock helper to prevent concurrent
 * double-booking of the same item for overlapping dates.
 */

import { getRedis } from "../client";
import { buildKey } from "../keys";
import { safeGetJSON, safeSetJSON, withCache, withLock, delKey } from "../helpers";
import { isFlagEnabled } from "../flags";

const TTL = {
  listings: 300,
  availability: 120,
  pricing: 3_600,
  contract: 86_400 * 30,
  vendor: 3_600,
  insurance: 86_400,
} as const;

const enabled = () => isFlagEnabled("rentalServices");

// ─────────────────────────────────────────────────────────────────────────────
// 1. Listings per category per zone
// ─────────────────────────────────────────────────────────────────────────────

export interface RentalListing {
  itemId: string;
  vendorId: string;
  name: string;
  thumbnailUrl?: string;
  categoryId: string;
  pricePerDayXAF: number;
  rating?: number;
}

export async function getOrFetchListings(
  categoryId: string,
  zoneId: string,
  fetchFn: () => Promise<RentalListing[]>,
): Promise<RentalListing[]> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("rentals", "listings", categoryId, zoneId), TTL.listings, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Availability calendar (per item per month) with optimistic locking
// ─────────────────────────────────────────────────────────────────────────────

export interface MonthAvailability {
  itemId: string;
  monthKey: string; // YYYY-MM
  /** ISO date string (YYYY-MM-DD) → "available" | "held" | "booked" */
  days: Record<string, "available" | "held" | "booked">;
  updatedAt: number;
}

export async function getMonthAvailability(itemId: string, monthKey: string): Promise<MonthAvailability | null> {
  if (!enabled()) return null;
  return safeGetJSON<MonthAvailability>(buildKey("rentals", "availability", itemId, monthKey));
}

export async function setMonthAvailability(a: MonthAvailability): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("rentals", "availability", a.itemId, a.monthKey), a, TTL.availability);
}

/** Concurrency-safe day-range hold. Returns conflicting day ISO strings (empty on success). */
export async function holdRentalDays(
  itemId: string,
  monthKey: string,
  dayKeys: string[],
): Promise<string[]> {
  if (!enabled()) return [];
  return withLock(
    `rental:item:${itemId}:${monthKey}`,
    5_000,
    async () => {
      const a = (await getMonthAvailability(itemId, monthKey)) ?? {
        itemId,
        monthKey,
        days: {},
        updatedAt: Date.now(),
      };
      const conflicts: string[] = [];
      for (const d of dayKeys) {
        if (a.days[d] === "held" || a.days[d] === "booked") conflicts.push(d);
      }
      if (conflicts.length > 0) return conflicts;
      for (const d of dayKeys) a.days[d] = "held";
      a.updatedAt = Date.now();
      await setMonthAvailability(a);
      return [];
    },
    { retryDelayMs: 50, maxRetries: 5 },
  );
}

export async function confirmRentalDays(itemId: string, monthKey: string, dayKeys: string[]): Promise<void> {
  if (!enabled()) return;
  await withLock(`rental:item:${itemId}:${monthKey}`, 5_000, async () => {
    const a = await getMonthAvailability(itemId, monthKey);
    if (!a) return;
    for (const d of dayKeys) if (a.days[d] === "held") a.days[d] = "booked";
    a.updatedAt = Date.now();
    await setMonthAvailability(a);
  });
}

export async function releaseRentalDays(itemId: string, monthKey: string, dayKeys: string[]): Promise<void> {
  if (!enabled()) return;
  await withLock(`rental:item:${itemId}:${monthKey}`, 5_000, async () => {
    const a = await getMonthAvailability(itemId, monthKey);
    if (!a) return;
    for (const d of dayKeys) if (a.days[d] === "held") a.days[d] = "available";
    a.updatedAt = Date.now();
    await setMonthAvailability(a);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Pricing tiers
// ─────────────────────────────────────────────────────────────────────────────

export interface PricingTier {
  categoryId: string;
  tiers: Array<{ minDays: number; maxDays: number; pricePerDayXAF: number }>;
}

export async function setPricing(p: PricingTier): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("rentals", "pricing", p.categoryId), p, TTL.pricing);
}

export async function getPricing(categoryId: string): Promise<PricingTier | null> {
  if (!enabled()) return null;
  return safeGetJSON<PricingTier>(buildKey("rentals", "pricing", categoryId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Active rental contract
// ─────────────────────────────────────────────────────────────────────────────

export interface RentalContract {
  contractId: string;
  itemId: string;
  vendorId: string;
  customerId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  status: "active" | "returned" | "overdue" | "cancelled";
  totalXAF: number;
  insuranceOptionId?: string;
}

export async function setContract(c: RentalContract): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("rentals", "contract", c.contractId), c, TTL.contract);
}

export async function getContract(contractId: string): Promise<RentalContract | null> {
  if (!enabled()) return null;
  return safeGetJSON<RentalContract>(buildKey("rentals", "contract", contractId));
}

export async function clearContract(contractId: string): Promise<void> {
  await delKey(buildKey("rentals", "contract", contractId));
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Vendor catalogue
// ─────────────────────────────────────────────────────────────────────────────

export async function getOrFetchVendorCatalogue(
  vendorId: string,
  fetchFn: () => Promise<RentalListing[]>,
): Promise<RentalListing[]> {
  if (!enabled()) return fetchFn();
  return withCache(buildKey("rentals", "vendor", vendorId, "catalogue"), TTL.vendor, fetchFn);
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Insurance options per category
// ─────────────────────────────────────────────────────────────────────────────

export interface InsuranceOption {
  optionId: string;
  name: string;
  pricePerDayXAF: number;
  coverageXAF: number;
  excessXAF: number;
  partner: string;
}

export async function setInsuranceOptions(categoryId: string, options: InsuranceOption[]): Promise<void> {
  if (!enabled()) return;
  await safeSetJSON(buildKey("rentals", "insurance", categoryId), options, TTL.insurance);
}

export async function getInsuranceOptions(categoryId: string): Promise<InsuranceOption[]> {
  if (!enabled()) return [];
  return (await safeGetJSON<InsuranceOption[]>(buildKey("rentals", "insurance", categoryId))) ?? [];
}
