/**
 * Eatalyft Redis — Cache Invalidation Strategies
 *
 *   1. EVENT-DRIVEN  — preferred. Domain events on `events:{vertical}` channel
 *                      trigger targeted key deletion.
 *   2. TTL-BASED     — automatic, no code (set in service modules).
 *   3. PATTERN-BASED — SCAN-driven; use sparingly, never KEYS.
 *
 * The invalidation listener is started by calling `startInvalidationListener()`
 * on the worker process (e.g. WebSocket Engine). It subscribes to every
 * `events:{vertical}` channel and dispatches to the appropriate handler.
 */

import { getRedis } from "./client";
import { KEY_PREFIX, VERTICALS, type Vertical } from "./keys";
import { events, type DomainEventPayload } from "./pubsub";
import { invalidateMenu } from "./services/food";
import { invalidateAvailability, invalidateDetail } from "./services/hotel";
import { invalidateProviderProfile } from "./services/homeservices";
import { invalidateProfile as invalidateNannyProfile } from "./services/nanny";

// ─────────────────────────────────────────────────────────────────────────────
// Pattern-based deletion (uses SCAN to avoid blocking the server)
// ─────────────────────────────────────────────────────────────────────────────

export async function invalidateByPattern(pattern: string): Promise<number> {
  const r = getRedis();
  if (!r) return 0;
  // Pattern is treated as relative to the key prefix unless it already begins with it.
  const fullPattern = pattern.startsWith(KEY_PREFIX) ? pattern : KEY_PREFIX + pattern;
  let cursor = "0";
  let deleted = 0;
  try {
    do {
      const [next, keys] = await r.scan(cursor, "MATCH", fullPattern, "COUNT", 200);
      cursor = next;
      if (keys.length > 0) deleted += await r.del(...keys);
    } while (cursor !== "0");
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[invalidation] pattern delete failed for ${fullPattern}:`, (err as Error).message);
  }
  return deleted;
}

export async function invalidateKeys(keys: string[]): Promise<number> {
  if (keys.length === 0) return 0;
  const r = getRedis();
  if (!r) return 0;
  try {
    return await r.del(...keys);
  } catch {
    return 0;
  }
}

/** Nuclear option — drop every key for a given vertical. */
export async function invalidateVertical(vertical: Vertical): Promise<number> {
  return invalidateByPattern(`${vertical}:*`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Domain-event handlers
// ─────────────────────────────────────────────────────────────────────────────

type EventHandler = (event: DomainEventPayload) => Promise<void>;

const HANDLERS: Record<Vertical, Record<string, EventHandler>> = {
  rides: {
    "driver.offline": async (e) => {
      await invalidateByPattern(`rides:driver:${e.entityId}:*`);
    },
    "trip.completed": async (e) => {
      await invalidateByPattern(`rides:trip:${e.entityId}`);
    },
  },
  logistics: {
    "parcel.delivered": async (e) => {
      await invalidateByPattern(`logistics:parcel:${e.entityId}`);
    },
  },
  food: {
    "menu.updated": async (e) => {
      await invalidateMenu(e.entityId);
    },
    "restaurant.statusChanged": async (e) => {
      await invalidateByPattern(`food:status:${e.entityId}`);
    },
  },
  grocery: {
    "stock.updated": async (e) => {
      const productId = String(e.data?.productId ?? "");
      const storeId = e.entityId;
      if (productId) await invalidateByPattern(`grocery:stock:${storeId}:${productId}`);
    },
    "catalogue.updated": async (e) => {
      await invalidateByPattern(`grocery:catalogue:${e.entityId}:*`);
    },
  },
  pharmacy: {
    "prescription.reviewed": async (e) => {
      await invalidateByPattern(`pharmacy:prescription:${e.entityId}`);
    },
  },
  bus: {
    "seat.booked": async (e) => {
      await invalidateByPattern(`bus:seats:${e.entityId}`);
    },
    "schedule.updated": async (e) => {
      await invalidateByPattern(`bus:schedule:${e.entityId}:*`);
    },
  },
  hotel: {
    "pricing.updated": async (e) => {
      await invalidateAvailability(e.entityId);
    },
    "detail.updated": async (e) => {
      await invalidateDetail(e.entityId);
    },
  },
  flights: {
    "fare.updated": async (e) => {
      const fareCode = String(e.data?.fareCode ?? "");
      if (fareCode) await invalidateByPattern(`flights:farerules:${fareCode}`);
    },
  },
  homeservices: {
    "review.added": async (e) => {
      await invalidateProviderProfile(e.entityId);
    },
    "provider.profileUpdated": async (e) => {
      await invalidateProviderProfile(e.entityId);
    },
  },
  nanny: {
    "background.checkComplete": async (e) => {
      await invalidateNannyProfile(e.entityId);
    },
    "review.added": async (e) => {
      await invalidateNannyProfile(e.entityId);
    },
  },
  rentals: {
    "booking.confirmed": async (e) => {
      const monthKey = String(e.data?.monthKey ?? "");
      if (monthKey) await invalidateByPattern(`rentals:availability:${e.entityId}:${monthKey}`);
    },
  },
};

let started = false;
const unsubscribers: Array<() => Promise<void>> = [];

export async function startInvalidationListener(): Promise<void> {
  if (started) return;
  started = true;
  for (const vertical of Object.keys(VERTICALS) as Vertical[]) {
    const unsub = await events.subscribe(vertical, async (event) => {
      const handlers = HANDLERS[vertical];
      const h = handlers?.[event.type];
      if (!h) return;
      try {
        await h(event);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error(`[invalidation:${vertical}] handler '${event.type}' failed:`, err);
      }
    });
    unsubscribers.push(unsub);
  }
  // eslint-disable-next-line no-console
  console.log("[invalidation] listener started for all verticals");
}

export async function stopInvalidationListener(): Promise<void> {
  for (const u of unsubscribers) await u();
  unsubscribers.length = 0;
  started = false;
}

/** Convenience publisher used by API routes to emit a domain event. */
export async function emitDomainEvent(
  vertical: Vertical,
  type: string,
  entityId: string,
  data?: Record<string, unknown>,
): Promise<void> {
  await events.publish(vertical, { type, entityId, data, timestamp: Date.now() });
}
