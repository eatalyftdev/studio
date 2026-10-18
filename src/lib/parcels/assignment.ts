/**
 * EataLyft Parcels — assignment engine (server-only).
 *
 * Offers are operational in Firestore (`parcels/{id}.currentOffer` + a
 * `parcel_offers` log) and mirrored to Supabase `parcel_assignments` when the
 * SQL mirror row resolves. Flow:
 *   manual (admin/dispatch) or auto-suggest (nearest available agent,
 *   haversine over Firestore presence — live_locations is Supabase-auth
 *   keyed and cannot map Firebase agent UIDs, documented in ARCHITECTURE)
 *   → offered (5-min TTL) → accepted (parcel → assigned + OTP issued) |
 *   declined/expired → next-nearest re-offer → awaiting_assignment when empty.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { haversineDistance } from '@/lib/utils';
import { issueDeliveryOtp } from './service';
import { OFFER_TTL_MS } from './service';

export interface NearbyAgent {
  uid: string;
  distanceKm: number;
}

export async function suggestAgents(
  pickup: { lat: number; lng: number },
  exclude: string[] = [],
  limit = 5
): Promise<NearbyAgent[]> {
  const db = getDb();
  if (!db) return [];
  const snap = await db
    .collection('agents')
    .where('availability', '==', 'available')
    .limit(50)
    .get();
  const ranked: NearbyAgent[] = [];
  snap.forEach((d) => {
    if (exclude.includes(d.id)) return;
    const loc = (d.data() as Record<string, unknown>).location as
      | { latitude?: number; longitude?: number; lat?: number; lng?: number }
      | undefined;
    const lat = Number(loc?.latitude ?? loc?.lat ?? NaN);
    const lng = Number(loc?.longitude ?? loc?.lng ?? NaN);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    ranked.push({
      uid: d.id,
      distanceKm: haversineDistance(
        { latitude: pickup.lat, longitude: pickup.lng },
        { latitude: lat, longitude: lng }
      ),
    });
  });
  return ranked.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, limit);
}

async function supabaseParcelId(firebaseId: string): Promise<string | null> {
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const sb = getAdminClient();
    if (!sb) return null;
    const { data } = await sb.from('parcels').select('id').eq('payment_ref', firebaseId).maybeSingle();
    return (data as { id?: string } | null)?.id ?? null;
  } catch {
    return null;
  }
}

function mirrorOffer(row: Record<string, unknown>): void {
  (async () => {
    try {
      const { getAdminClient } = await import('@/lib/supabase/admin');
      const sb = getAdminClient();
      if (!sb) return;
      await sb.from('parcel_assignments').insert(row);
    } catch { /* best-effort */ }
  })();
}

export interface OfferInput {
  parcelId: string;
  agentUid?: string | null;
  actorUid: string;
  actorRole: string;
  exclude?: string[];
}

export async function offerParcel(input: OfferInput) {
  const db = getDb();
  if (!db) throw Object.assign(new Error('DATABASE_OFFLINE'), { status: 503 });
  const ref = db.collection('parcels').doc(input.parcelId);
  const snap = await ref.get();
  if (!snap.exists) throw Object.assign(new Error('Parcel not found.'), { status: 404 });
  const p = snap.data() as Record<string, unknown>;
  const status = String(p.status || 'requested');
  if (!['awaiting_assignment', 'requested', 'pending', 'payment_confirmed', 'failed', 'returned'].includes(status)) {
    throw Object.assign(new Error(`Parcel is ${status} — not assignable.`), { status: 422 });
  }

  let agentUid = input.agentUid || null;
  let distanceKm: number | null = null;
  if (!agentUid) {
    const pickup = p.pickupCoords as { latitude?: number; longitude?: number; lat?: number; lng?: number } | undefined;
    const lat = Number(pickup?.latitude ?? pickup?.lat ?? NaN);
    const lng = Number(pickup?.longitude ?? pickup?.lng ?? NaN);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw Object.assign(new Error('Pickup coordinates missing — manual agent required.'), { status: 422 });
    }
    const [best] = await suggestAgents({ lat, lng }, input.exclude ?? [], 1);
    if (!best) throw Object.assign(new Error('NO_AGENTS_AVAILABLE'), { status: 404 });
    agentUid = best.uid;
    distanceKm = best.distanceKm;
  }

  const agentSnap = await db.collection('agents').doc(agentUid).get();
  if (!agentSnap.exists) throw Object.assign(new Error('Agent not found.'), { status: 404 });
  if ((agentSnap.data() as Record<string, unknown>).availability !== 'available') {
    throw Object.assign(new Error('Agent is not available.'), { status: 409 });
  }

  const expiresAt = new Date(Date.now() + OFFER_TTL_MS);
  const offer = {
    agentUid,
    offeredBy: input.actorUid,
    offeredAt: FieldValue.serverTimestamp(),
    expiresAt,
    distanceKm,
    auto: !input.agentUid,
  };
  await ref.update({
    status: status === 'awaiting_assignment' ? status : 'awaiting_assignment',
    currentOffer: offer,
    updatedAt: FieldValue.serverTimestamp(),
  });
  await db.collection('audits').add({
    action: 'parcel_offered',
    parcelId: input.parcelId,
    agentUid,
    offeredBy: input.actorUid,
    auto: !input.agentUid,
    timestamp: FieldValue.serverTimestamp(),
  });

  const sqlId = await supabaseParcelId(input.parcelId);
  if (sqlId) {
    mirrorOffer({
      parcel_id: sqlId,
      agent_uid: agentUid,
      status: 'offered',
      expires_at: expiresAt.toISOString(),
    });
  }

  try {
    const { fetchUserForNotification, notifyUser, NotificationEvent } = await import('@/lib/notifications');
    const u = await fetchUserForNotification(agentUid).catch(() => null);
    if (u) await notifyUser(u, ['fcm', 'whatsapp'], NotificationEvent.DRIVER_JOB_ALERT, { parcelId: input.parcelId }).catch(() => {});
  } catch { /* best-effort */ }

  return { success: true, parcelId: input.parcelId, agentUid, expiresAt: expiresAt.toISOString(), auto: !input.agentUid };
}

export async function respondOffer(parcelId: string, agentUid: string, accept: boolean, actorRole: string) {
  const db = getDb();
  if (!db) throw Object.assign(new Error('DATABASE_OFFLINE'), { status: 503 });
  const ref = db.collection('parcels').doc(parcelId);
  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw Object.assign(new Error('Parcel not found.'), { status: 404 });
    const p = snap.data() as Record<string, unknown>;
    const offer = p.currentOffer as { agentUid?: string; expiresAt?: unknown } | undefined;
    if (!offer?.agentUid || offer.agentUid !== agentUid) {
      throw Object.assign(new Error('No active offer for this agent.'), { status: 409 });
    }
    const exp = offer.expiresAt as { toDate?: () => Date } | undefined;
    if (exp?.toDate && exp.toDate().getTime() < Date.now()) {
      throw Object.assign(new Error('Offer expired.'), { status: 410 });
    }
    if (accept) {
      const agentRef = db.collection('agents').doc(agentUid);
      const aSnap = await tx.get(agentRef);
      if (!aSnap.exists || (aSnap.data() as Record<string, unknown>).availability !== 'available') {
        throw Object.assign(new Error('Agent is no longer available.'), { status: 409 });
      }
      tx.update(ref, {
        agentId: agentUid,
        status: 'assigned',
        assignedAt: FieldValue.serverTimestamp(),
        currentOffer: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.update(agentRef, {
        availability: 'busy',
        currentJobId: parcelId,
        jobType: 'parcel',
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      tx.update(ref, { currentOffer: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
    }
    return { wasStatus: String(p.status || 'requested') };
  });

  await db.collection('audits').add({
    action: accept ? 'parcel_offer_accepted' : 'parcel_offer_declined',
    parcelId,
    agentUid,
    timestamp: FieldValue.serverTimestamp(),
  });

  if (accept) {
    // Delivery OTP is issued at assignment so the sender can share it early.
    await issueDeliveryOtp(parcelId, agentUid).catch(() => null);
    try {
      const m = await import('@/lib/notify/order-workflow').catch(() => null);
      await m?.emitOrderEvent({ collection: 'parcels', docId: parcelId, event: 'order.assigned' }).catch(() => {});
    } catch { /* best-effort */ }
    return { success: true, parcelId, status: 'assigned', previousStatus: result.wasStatus };
  }

  // Declined → immediately re-offer the next-nearest agent (excluding this one).
  try {
    const snap = await ref.get();
    const p = snap.data() as Record<string, unknown>;
    const tried = [agentUid, ...((p.offerHistory as string[]) || [])];
    await ref.update({ offerHistory: tried });
    return await offerParcel({ parcelId, actorUid: agentUid, actorRole, exclude: tried });
  } catch (err) {
    if ((err as Error).message === 'NO_AGENTS_AVAILABLE') {
      return { success: true, parcelId, status: 'awaiting_assignment', note: 'No further agents available.' };
    }
    throw err;
  }
}

/** Expire stale offers; re-offer once, else leave awaiting_assignment. */
export async function expireOffers(parcelId?: string): Promise<{ expired: number; reoffered: number }> {
  const db = getDb();
  if (!db) throw Object.assign(new Error('DATABASE_OFFLINE'), { status: 503 });
  let q: FirebaseFirestore.Query = db.collection('parcels').where('status', '==', 'awaiting_assignment');
  if (parcelId) q = db.collection('parcels').where(FirebaseFirestore.FieldPath.documentId(), '==', parcelId);
  const snap = await q.limit(100).get();
  let expired = 0;
  let reoffered = 0;
  const now = Date.now();
  for (const doc of snap.docs) {
    const p = doc.data() as Record<string, unknown>;
    const offer = p.currentOffer as { agentUid?: string; expiresAt?: { toDate?: () => Date } } | undefined;
    if (!offer?.agentUid || !offer.expiresAt?.toDate || offer.expiresAt.toDate().getTime() > now) continue;
    expired += 1;
    const tried = [offer.agentUid, ...((p.offerHistory as string[]) || [])];
    await doc.ref.update({ currentOffer: FieldValue.delete(), offerHistory: tried });
    await db.collection('audits').add({
      action: 'parcel_offer_expired',
      parcelId: doc.id,
      agentUid: offer.agentUid,
      timestamp: FieldValue.serverTimestamp(),
    });
    try {
      await offerParcel({ parcelId: doc.id, actorUid: 'cron', actorRole: 'system', exclude: tried });
      reoffered += 1;
    } catch {
      // Nobody left — parcel waits in awaiting_assignment for manual dispatch.
    }
  }
  return { expired, reoffered };
}
