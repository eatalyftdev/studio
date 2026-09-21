/**
 * @fileOverview Order workflow → notifyEvent bridge (Phase 3, server-only).
 *
 * One helper for every mission transition. Reads the mission doc fresh (so
 * all verticals — rides/food/parcels via generic + namespaced routes — share
 * field fallbacks), builds customer + partner targets, and fans out with the
 * caller's event. Fire-and-forget from routes; never throws into the request.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import { notifyEvent } from './service';
import type { NotifyChannel, NotifyEvent, NotifyTarget } from './types';

export type OrderCollection = 'rides' | 'food_orders' | 'parcels';

function firstSegment(v: unknown): string {
  return String(v ?? '').split(',')[0].trim();
}

function shortId(id: string): string {
  return id.substring(0, 8).toUpperCase();
}

function moneyStr(doc: Record<string, unknown>): string {
  const n = Number(doc.totalAmount ?? doc.price ?? doc.fare ?? doc.totalCost ?? 0);
  return `${n.toLocaleString('fr-FR')} XAF`;
}

/** Default minutes before an unacknowledged urgent alert escalates (admin-overridable). */
export const DEFAULT_ESCALATE_MIN = 5;

/** Pure: is an unacknowledged urgent alert due for escalation? */
export function isEscalationDue(createdMs: number, nowMs: number, escalateMin: number): boolean {
  if (!Number.isFinite(createdMs) || !Number.isFinite(nowMs) || escalateMin <= 0) return false;
  return nowMs - createdMs >= escalateMin * 60_000;
}

/**
 * Emit a workflow event for a mission. No-op (logged) when the doc is missing
 * or the backend is offline — the order write itself already succeeded.
 */
export async function emitOrderEvent(args: {
  collection: OrderCollection;
  docId: string;
  event: NotifyEvent;
  extraTargets?: NotifyTarget[];
  /**
   * Channel override. Pass ['inapp'] where a legacy notifyUser() already
   * covers whatsapp/fcm/email (avoids duplicate provider sends).
   */
  channels?: NotifyChannel[];
}): Promise<void> {
  try {
    const db = getAdminFirestore();
    if (!db) return;
    const snap = await db.collection(args.collection).doc(args.docId).get();
    if (!snap.exists) return;
    const d = snap.data() as Record<string, unknown>;

    const targets: NotifyTarget[] = [...(args.extraTargets ?? [])];
    if (typeof d.userId === 'string' && d.userId) targets.push({ userId: d.userId });
    const partner = (d.driverId ?? d.agentId) as string | undefined;
    if (typeof partner === 'string' && partner) targets.push({ userId: partner });

    const items = Array.isArray(d.items)
      ? d.items
          .slice(0, 3)
          .map((i: unknown) => `${(i as { quantity?: number })?.quantity ?? 1}x ${(i as { name?: string })?.name ?? 'item'}`)
          .join(', ')
      : undefined;

    await notifyEvent({
      event: args.event,
      entityId: args.docId,
      targets,
      ...(args.channels ? { channels: args.channels } : {}),
      params: {
        orderId: shortId(args.docId),
        amount: moneyStr(d),
        zone: [firstSegment(d.pickupLocation ?? d.pickupAddress), firstSegment(d.dropoffLocation ?? d.dropoffAddress ?? d.deliveryAddress)]
          .filter(Boolean)
          .join(' → '),
        ...(items ? { items } : {}),
        agent: shortId(partner ?? ''),
      },
      // Status transitions are unique per (event, entity) — the dedupe key is
      // the idempotency guarantee for retried route calls.
    });
  } catch {
    /* order flow must never break on notification failure */
  }
}
