/**
 * Eatalyft Redis — Real-Time Pub/Sub
 *
 * Channels for live tracking, dispatch broadcasts, push notifications, and
 * surge price updates. Uses the dedicated subscriber/publisher connections
 * from client.ts (ioredis requires separate clients in subscribe state).
 *
 * Channel name convention:
 *   eatalyft:{env}:tracking:{orderId}
 *   eatalyft:{env}:dispatch:{vertical}:{zone}
 *   eatalyft:{env}:notifications:{userId}
 *   eatalyft:{env}:surge:{vertical}:{zoneId}
 *   eatalyft:{env}:events:{vertical}
 */

import { getPublisher, getSubscriber } from "./client";
import { buildKey } from "./keys";

export type TrackingPayload = {
  driverId: string;
  lat: number;
  lng: number;
  etaSeconds?: number;
  speedKmh?: number;
  timestamp: number;
};

export type DispatchPayload = {
  orderId: string;
  orderType: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLat?: number;
  dropoffLng?: number;
  priority?: "low" | "normal" | "high";
  fareXAF?: number;
  expiresAt?: number;
};

export type NotificationPayload = {
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  channel?: "push" | "sms" | "email" | "whatsapp";
};

export type SurgePayload = {
  multiplier: number;
  reason?: string;
  effectiveAt: number;
};

export type DomainEventPayload = {
  type: string;
  entityId: string;
  data?: Record<string, unknown>;
  timestamp: number;
};

type Unsubscribe = () => Promise<void>;

// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

function channel(...segments: Array<string | number>): string {
  return buildKey(...segments);
}

async function publish(ch: string, payload: unknown): Promise<number> {
  const p = getPublisher();
  if (!p) return 0;
  try {
    return await p.publish(ch, JSON.stringify(payload));
  } catch {
    return 0;
  }
}

async function subscribe<T>(
  ch: string,
  handler: (payload: T) => void | Promise<void>,
): Promise<Unsubscribe> {
  const s = getSubscriber();
  if (!s) return async () => undefined;
  try {
    await s.subscribe(ch);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`[redis pubsub] failed to subscribe to ${ch}:`, (err as Error).message);
    return async () => undefined;
  }

  const listener = (msgChannel: string, message: string) => {
    if (msgChannel !== ch) return;
    try {
      const data = JSON.parse(message) as T;
      Promise.resolve(handler(data)).catch((err) => {
        // eslint-disable-next-line no-console
        console.error(`[redis pubsub] handler error on ${ch}:`, err);
      });
    } catch {
      /* malformed payload — ignore */
    }
  };
  s.on("message", listener);

  return async () => {
    try {
      s.off("message", listener);
      await s.unsubscribe(ch);
    } catch {
      /* noop */
    }
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Tracking — order/parcel/ride live GPS
// ─────────────────────────────────────────────────────────────────────────────

export const tracking = {
  publish: (orderId: string, payload: TrackingPayload) =>
    publish(channel("tracking", orderId), payload),
  subscribe: (orderId: string, handler: (payload: TrackingPayload) => void) =>
    subscribe<TrackingPayload>(channel("tracking", orderId), handler),
};

// ─────────────────────────────────────────────────────────────────────────────
// Dispatch — broadcast new orders to drivers in a zone
// ─────────────────────────────────────────────────────────────────────────────

export const dispatch = {
  publish: (vertical: string, zone: string, payload: DispatchPayload) =>
    publish(channel("dispatch", vertical, zone), payload),
  subscribe: (
    vertical: string,
    zone: string,
    handler: (payload: DispatchPayload) => void,
  ) => subscribe<DispatchPayload>(channel("dispatch", vertical, zone), handler),
};

// ─────────────────────────────────────────────────────────────────────────────
// Notifications — push notification fanout
// ─────────────────────────────────────────────────────────────────────────────

export const notifications = {
  publish: (userId: string, payload: NotificationPayload) =>
    publish(channel("notifications", userId), payload),
  subscribe: (userId: string, handler: (payload: NotificationPayload) => void) =>
    subscribe<NotificationPayload>(channel("notifications", userId), handler),
};

// ─────────────────────────────────────────────────────────────────────────────
// Surge — broadcast surge multiplier per zone
// ─────────────────────────────────────────────────────────────────────────────

export const surge = {
  publish: (vertical: string, zoneId: string, payload: SurgePayload) =>
    publish(channel("surge", vertical, zoneId), payload),
  subscribe: (
    vertical: string,
    zoneId: string,
    handler: (payload: SurgePayload) => void,
  ) => subscribe<SurgePayload>(channel("surge", vertical, zoneId), handler),
};

// ─────────────────────────────────────────────────────────────────────────────
// Domain events — fans out to invalidation service
// ─────────────────────────────────────────────────────────────────────────────

export const events = {
  publish: (vertical: string, payload: DomainEventPayload) =>
    publish(channel("events", vertical), payload),
  subscribe: (vertical: string, handler: (payload: DomainEventPayload) => void) =>
    subscribe<DomainEventPayload>(channel("events", vertical), handler),
};
