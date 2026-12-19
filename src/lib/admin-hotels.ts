/**
 * Admin hotels lib (Phase 5, server-only). Thin routes in
 * src/app/api/admin/hotels/{properties,bookings,payouts,reviews}/ delegate here.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export async function audit(actor: string, action: string, id: string | null, details: unknown): Promise<void> {
  try {
    const db = getAdminFirestore();
    if (!db) return;
    await db.collection('audit_logs').add({
      action: `hotels:${action}`, actor_id: actor, target_id: id, target_type: 'hotels',
      details: details ?? {}, created_at: new Date(),
    });
  } catch {
    // best-effort
  }
}

export function limitOf(request: NextRequest): number {
  return Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 300);
}

export async function listProperties(request: NextRequest, auth: AuthContext): Promise<NextResponse> {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  const status = request.nextUrl.searchParams.get('status') || '';
  let q: FirebaseFirestore.Query = db.collection('hotel_properties').orderBy('updated_at', 'desc').limit(limitOf(request));
  if (status) q = q.where('status', '==', status);
  const snap = await q.get();
  await audit(auth.uid, 'properties:view', null, { count: snap.size });
  return NextResponse.json({ items: snap.docs.map((d) => d.data()) });
}

export async function listBookings(request: NextRequest, auth: AuthContext): Promise<NextResponse> {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  const p = request.nextUrl.searchParams;
  const status = p.get('status') || '';
  const property = p.get('property') || '';
  let q: FirebaseFirestore.Query = db.collection('hotel_bookings').orderBy('created_at', 'desc').limit(limitOf(request));
  if (status) q = q.where('status', '==', status);
  if (property) q = q.where('property_id', '==', property);
  const snap = await q.get();
  await audit(auth.uid, 'bookings:view', null, { count: snap.size });
  return NextResponse.json({ items: snap.docs.map((d) => d.data()) });
}

export async function listPayouts(request: NextRequest, auth: AuthContext): Promise<NextResponse> {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  const status = request.nextUrl.searchParams.get('status') || '';
  let q: FirebaseFirestore.Query = db.collection('manager_payouts').orderBy('created_at', 'desc').limit(limitOf(request));
  if (status) q = q.where('status', '==', status);
  const snap = await q.get();
  let commissionPct = 10;
  try {
    const settingsDoc = await db.collection('system').doc('app_settings').get();
    if (settingsDoc.exists) {
      const d = settingsDoc.data() as Record<string, unknown>;
      const v = Number(d['hotel_commission_pct']);
      if (Number.isFinite(v)) commissionPct = v;
    }
  } catch { /* default 10 */ }
  await audit(auth.uid, 'payouts:view', null, { count: snap.size });
  return NextResponse.json({ items: snap.docs.map((d) => d.data()), commissionPct });
}

export async function listReviews(request: NextRequest, auth: AuthContext): Promise<NextResponse> {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  const status = request.nextUrl.searchParams.get('status') || '';
  let q: FirebaseFirestore.Query = db.collection('hotel_reviews').orderBy('created_at', 'desc').limit(limitOf(request));
  if (status) q = q.where('status', '==', status);
  const snap = await q.get();
  const disputesSnap = await db.collection('hotel_bookings').where('status', '==', 'disputed').limit(100).get();
  await audit(auth.uid, 'reviews:view', null, { count: snap.size });
  return NextResponse.json({
    items: snap.docs.map((d) => d.data()),
    disputes: disputesSnap.docs.map((d) => d.data()),
  });
}

const BodySchema = z.object({
  id: z.string().uuid().optional(),
  status: z.string().optional(),
  rejection_reason: z.string().max(500).optional(),
  action: z.enum(['pay', 'refund', 'cancel', 'dispute', 'resolve']).optional(),
  commissionPct: z.number().min(0).max(90).optional(),
  detail: z.string().max(500).optional(),
});

export type AdminBody = z.infer<typeof BodySchema>;

export function parseBody(raw: unknown): { ok: true; body: AdminBody } | { ok: false; res: NextResponse } {
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return { ok: false, res: NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 }) };
  return { ok: true, body: parsed.data };
}

export function needsPayouts(b: AdminBody): boolean {
  return b.action === 'pay' || b.action === 'refund' || b.commissionPct !== undefined;
}

export function payoutsAllowed(auth: AuthContext): boolean {
  return auth.permissions.includes('*') || auth.permissions.includes('payouts') || auth.isSuperAdmin;
}

export async function mutateProperties(auth: AuthContext, b: AdminBody): Promise<NextResponse> {
  if (!b.id || !['live', 'paused', 'rejected', 'pending_review'].includes(b.status ?? '')) {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  if (b.status === 'live') {
    // KYC required before publishing: the owning manager must be VERIFIED.
    const propDoc = await db.collection('hotel_properties').doc(b.id).get();
    if (!propDoc.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const managerUid = (propDoc.data() as { manager_uid?: string }).manager_uid;
    if (!managerUid) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const { kycTierOf } = await import('@/lib/listings');
    const { status: kyc } = await kycTierOf(managerUid);
    if (kyc !== 'VERIFIED') {
      await audit(auth.uid, 'properties:live-blocked-kyc', b.id, { managerUid, kyc });
      return NextResponse.json(
        { error: 'KYC_REQUIRED', message: 'Manager identity verification (VERIFIED) is required to publish.' },
        { status: 422 }
      );
    }
  }
  await db.collection('hotel_properties').doc(b.id).update({
    status: b.status,
    rejection_reason: b.status === 'rejected' ? (b.rejection_reason ?? null) : null,
    updated_at: new Date().toISOString(),
  });
  await audit(auth.uid, `properties:${b.status}`, b.id, { reason: b.rejection_reason ?? null });
  return NextResponse.json({ success: true });
}

export async function mutateBookings(auth: AuthContext, b: AdminBody): Promise<NextResponse> {
  if (!b.id || !b.action) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  if (b.action === 'cancel') {
    await db.collection('hotel_bookings').doc(b.id).update({ status: 'cancelled', cancel_reason: b.detail ?? 'admin-cancelled' });
    await db.collection('manager_payouts').where('booking_id', '==', b.id).where('status', '==', 'pending').limit(1).get()
      .then((snap) => snap.forEach((d) => d.ref.update({ status: 'cancelled' })));
  } else if (b.action === 'dispute') {
    await db.collection('hotel_bookings').doc(b.id).update({ status: 'disputed', dispute_note: b.detail ?? '' });
  } else if (b.action === 'resolve') {
    await db.collection('hotel_bookings').doc(b.id).update({ status: 'confirmed', dispute_note: null });
  } else if (b.action === 'refund') {
    const bookingDoc = await db.collection('hotel_bookings').doc(b.id).get();
    const bk = bookingDoc.exists ? (bookingDoc.data() as { total_minor: number; currency: string; code: string }) : null;
    if (!bk) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    await db.collection('hotel_bookings').doc(b.id).update({ status: 'refunded' });
    await db.collection('booking_payments').add({
      booking_id: b.id, kind: 'refund', amount_minor: bk.total_minor, currency: bk.currency, reference: bk.code,
      created_at: new Date().toISOString(),
    });
    await db.collection('manager_payouts').where('booking_id', '==', b.id).where('status', '==', 'pending').limit(1).get()
      .then((snap) => snap.forEach((d) => d.ref.update({ status: 'cancelled' })));
  } else {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  await audit(auth.uid, `bookings:${b.action}`, b.id, { detail: b.detail ?? null });
  return NextResponse.json({ success: true });
}

export async function mutatePayouts(auth: AuthContext, b: AdminBody): Promise<NextResponse> {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  if (b.commissionPct !== undefined) {
    await db.collection('system').doc('app_settings').set(
      { key: 'hotel_commission_pct', value: String(b.commissionPct), description: 'Platform commission % on hotel bookings' },
      { merge: true },
    );
    await audit(auth.uid, 'commission:set', null, { pct: b.commissionPct });
    return NextResponse.json({ success: true });
  }
  if (!b.id || b.action !== 'pay') return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  await db.collection('manager_payouts').doc(b.id).update({ status: 'paid', paid_at: new Date().toISOString() });
  await audit(auth.uid, 'payout:pay', b.id, {});
  return NextResponse.json({ success: true });
}

export async function mutateReviews(auth: AuthContext, b: AdminBody): Promise<NextResponse> {
  if (!b.id || !['live', 'hidden'].includes(b.status ?? '')) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  await db.collection('hotel_reviews').doc(b.id).update({ status: b.status });
  await audit(auth.uid, `reviews:${b.status}`, b.id, {});
  return NextResponse.json({ success: true });
}
