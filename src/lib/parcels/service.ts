/**
 * EataLyft Parcels — lifecycle service (server-only).
 *
 * Firestore `parcels/{id}` is the live operational doc; Supabase
 * (parcels/parcel_events/parcel_assignments) is the SQL mirror + audit trail.
 * Every transition writes a timeline row; delivery credits the agent wallet
 * (Firestore wallets/{uid} + transactions mirror — the Phase 7 ledger reads
 * these as its inputs) and emits notifications (fire-and-forget).
 *
 * EARNINGS RULE (documented): the agent keeps 85% of the parcel price, the
 * platform keeps 15%. Rates live here until the admin fee console lands
 * (Phase 7); changing them is a one-line edit + redeploy, and every payout
 * records the applied rates in its proof payload.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { assertTransition } from './machine';
import { generateDeliveryOtp, verifyDeliveryOtp } from './otp';

export const AGENT_EARNING_RATE = 0.85;
export const PLATFORM_FEE_RATE = 0.15;
export const OFFER_TTL_MS = 5 * 60_000;

export interface TransitionInput {
  parcelId: string;
  to: string;
  actorUid: string;
  actorRole: string;
  ip?: string | null;
  otp?: string | null;
  photoUrl?: string | null;
  note?: string | null;
}

function mirrorEvent(firebaseId: string, row: Record<string, unknown>): void {
  (async () => {
    try {
      const { getAdminClient } = await import('@/lib/supabase/admin');
      const sb = getAdminClient();
      if (!sb) return;
      const { data } = await sb.from('parcels').select('id').eq('payment_ref', firebaseId).maybeSingle();
      const parcelId = (data as { id?: string } | null)?.id;
      if (!parcelId) return; // No SQL mirror row (legacy parcel) — Firestore audits remain the trail.
      await sb.from('parcel_events').insert({ parcel_id: parcelId, ...row });
    } catch { /* best-effort */ }
  })();
}

function mirrorParcelStatus(firebaseId: string, patch: Record<string, unknown>): void {
  (async () => {
    try {
      const { getAdminClient } = await import('@/lib/supabase/admin');
      const sb = getAdminClient();
      if (!sb) return;
      // Supabase parcels rows are keyed by uuid; the Firestore doc id rides
      // in payment_ref when the mirror created it — match defensively.
      await sb.from('parcels').update(patch).eq('payment_ref', firebaseId);
    } catch { /* best-effort */ }
  })();
}

export async function transitionParcel(input: TransitionInput) {
  const db = getDb();
  if (!db) throw Object.assign(new Error('DATABASE_OFFLINE'), { status: 503 });
  const ref = db.collection('parcels').doc(input.parcelId);
  const snap = await ref.get();
  if (!snap.exists) throw Object.assign(new Error('Parcel not found.'), { status: 404 });
  const p = snap.data() as Record<string, unknown>;
  const from = String(p.status || 'requested');

  assertTransition(from, input.to);
  const err = (msg: string, status = 422): Error => Object.assign(new Error(msg), { status });

  if (input.to === 'assigned' && !p.agentId && !(input as { agentId?: string }).agentId) {
    throw err('An assigned agent is required (use the assign endpoint first).');
  }

  let proof: Record<string, unknown> = {};
  if (input.to === 'delivered') {
    const hash = p.deliveryOtpHash as string | undefined;
    if (!hash) throw err('No delivery code was issued for this parcel.');
    if (!input.otp || !verifyDeliveryOtp(input.otp, hash)) {
      throw Object.assign(new Error('Invalid delivery code.'), { status: 400 });
    }
    if (input.photoUrl) {
      if (!/^https:\/\//.test(input.photoUrl) || input.photoUrl.length > 1000) {
        throw err('Invalid photo URL.');
      }
      proof = { photoUrl: input.photoUrl };
    }
  }

  const patch: Record<string, unknown> = {
    status: input.to,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (input.to === 'picked_up') patch.pickedUpAt = FieldValue.serverTimestamp();
  if (input.to === 'delivered') {
    patch.deliveredAt = FieldValue.serverTimestamp();
    if (input.photoUrl) patch.deliveryPhotoUrl = input.photoUrl;
  }
  if (input.to === 'settled') patch.settledAt = FieldValue.serverTimestamp();

  await ref.update(patch);

  const eventRow = {
    from_status: from,
    to_status: input.to,
    actor_uid: input.actorUid,
    actor_role: input.actorRole,
    note: input.note ?? null,
    proof,
  };

  // Firestore audit (primary trail, immediate).
  await db.collection('audits').add({
    action: `parcel_${input.to}`,
    parcelId: input.parcelId,
    from,
    to: input.to,
    actorUid: input.actorUid,
    actorRole: input.actorRole,
    ip: input.ip ?? null,
    note: input.note ?? null,
    proof,
    timestamp: FieldValue.serverTimestamp(),
  });

  // Supabase timeline mirror (parcel_id resolution is best-effort).
  mirrorEvent(snap.id, eventRow);
  mirrorParcelStatus(input.parcelId, { status: input.to, updated_at: new Date().toISOString() });

  // Delivery confirmation → agent earnings (ledger input, Phase 7 reads this).
  let earnings: { agentUid: string; gross: number; agent: number; platform: number } | null = null;
  if (input.to === 'delivered') {
    earnings = await creditAgentEarnings(db, snap.id, p);
  }

  // Notify sender + agent (never blocks, never rolls back).
  try {
    const m = await import('@/lib/notify/order-workflow').catch(() => null);
    await m?.emitOrderEvent({ collection: 'parcels', docId: snap.id, event: 'order.delivered' }).catch(() => {});
  } catch { /* best-effort */ }

  return { success: true, id: snap.id, from, to: input.to, earnings };
}

async function creditAgentEarnings(
  db: FirebaseFirestore.Firestore,
  parcelId: string,
  p: Record<string, unknown>
): Promise<{ agentUid: string; gross: number; agent: number; platform: number } | null> {
  const agentUid = String(p.agentId || p.delivery_agent_id || '');
  const gross = Math.round(Number(p.price || 0));
  if (!agentUid || gross <= 0) return null;
  const agent = Math.round(gross * AGENT_EARNING_RATE);
  const platform = gross - agent;
  const now = FieldValue.serverTimestamp();
  const ref = `PE-${parcelId.slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;

  await db.runTransaction(async (tx) => {
    const walletRef = db.collection('wallets').doc(agentUid);
    const wSnap = await tx.get(walletRef);
    const balance = Number(wSnap.exists ? ((wSnap.data() as Record<string, unknown>).balance ?? 0) : 0);
    if (wSnap.exists) tx.update(walletRef, { balance: FieldValue.increment(agent), updatedAt: now });
    else tx.set(walletRef, { balance: agent, points: 0, currency: 'XAF', createdAt: now });

    const ledgerRef = db.collection('transactions').doc();
    tx.set(ledgerRef, {
      ref,
      userId: agentUid,
      type: 'parcel_earning',
      category: 'parcel',
      amount: agent,
      netAmount: agent,
      feeAmount: platform,
      feeRate: PLATFORM_FEE_RATE,
      earningRate: AGENT_EARNING_RATE,
      currency: 'XAF',
      status: 'completed',
      parcelId,
      newBalance: balance + agent,
      description: `Parcel delivery earning (${parcelId})`,
      createdAt: now,
      transactionDate: now,
    });
    const mirrorRef = db.collection('users').doc(agentUid).collection('transactions').doc(ledgerRef.id);
    tx.set(mirrorRef, {
      ref,
      type: 'credit',
      category: 'parcel',
      amount: agent,
      netAmount: agent,
      feeAmount: 0,
      currency: 'XAF',
      status: 'completed',
      parcelId,
      newBalance: balance + agent,
      description: `Parcel delivery earning`,
      createdAt: now,
      transactionDate: now,
    });
    tx.update(db.collection('parcels').doc(parcelId), {
      earningsMinor: agent,
      platformFeeMinor: platform,
      settledAt: now,
    });
  });
  mirrorParcelStatus(parcelId, { earnings_minor: agent, settled_at: new Date().toISOString() });
  return { agentUid, gross, agent, platform };
}

/** Issue a fresh delivery OTP (hash stored, code returned once to the sender). */
export async function issueDeliveryOtp(parcelId: string, actorUid: string) {
  const db = getDb();
  if (!db) throw Object.assign(new Error('DATABASE_OFFLINE'), { status: 503 });
  const { code, hash } = generateDeliveryOtp();
  await db.collection('parcels').doc(parcelId).update({
    deliveryOtpHash: hash,
    deliveryOtpIssuedAt: FieldValue.serverTimestamp(),
    deliveryOtpIssuedBy: actorUid,
    updatedAt: FieldValue.serverTimestamp(),
  });
  mirrorParcelStatus(parcelId, { delivery_otp_hash: hash });
  return { code };
}
