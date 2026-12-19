/**
 * POST /api/hotels/book — confirm a hold into an idempotent booking (Phase 5).
 * Body: { holdId, guestName, guestPhone, guestEmail?, idempotencyKey }.
 * Validates hold (owner, unconsumed, unexpired) → reprices nights → KYC gate
 * → wallet debit (XAF v1) → booking + ledger rows + manager payout (pending)
 * → hold consumed. All-or-nothing ordering with compensating release.
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { getDb } from '@/ai/firebase';
import { HotelError, commissionPct, nightsBetween, priceRoom, voucherCode } from '@/lib/hotels';
import { KycGateError, gateResponse, requireKycTier } from '@/lib/kyc/gating';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const BodySchema = z.object({
  holdId: z.string().uuid(),
  guestName: z.string().trim().min(2).max(120),
  guestPhone: z.string().trim().min(8).max(20),
  guestEmail: z.string().email().max(120).optional(),
  idempotencyKey: z.string().min(8).max(128),
});

const TAXES_BPS = 0; // taxes/fees itemized at zero in v1 (breakdown UI-ready)

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/hotels/book', 10, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;

  // Idempotency first: same key → same booking, no double charge.
  const db = getAdminFirestore();
  if (!db) throw new HotelError('DB_OFFLINE', 'Server not configured.', 503);

  const priorSnap = await db.collection('hotel_bookings').where('idempotency_key', '==', b.idempotencyKey).limit(1).get();
  if (!priorSnap.empty) {
    const prior = priorSnap.docs[0].data() as Record<string, unknown>;
    return NextResponse.json({ success: true, booking: prior, duplicate: true });
  }

  try {
    const holdSnap = await db.collection('booking_holds').doc(b.holdId).get();
    const h = holdSnap.data() as { user_uid: string; room_type_id: string; check_in: string; check_out: string; guests: number; expires_at: string; consumed: boolean } | undefined;
    if (!holdSnap.exists || !h || h.user_uid !== uid) throw new HotelError('NO_HOLD', 'Hold not found.', 404);
    if (h.consumed) throw new HotelError('HOLD_USED', 'Hold already consumed.', 409);
    if (new Date(h.expires_at).getTime() <= Date.now()) throw new HotelError('HOLD_EXPIRED', 'Hold expired — start a new search.', 410);

    const roomSnap = await db.collection('hotel_room_types').doc(h.room_type_id).get();
    const r = roomSnap.data() as Record<string, unknown> | undefined;
    if (!roomSnap.exists || !r) throw new HotelError('NO_ROOM', 'Room gone.', 404);
    const currency = String(r.currency ?? 'XAF');
    if (currency !== 'XAF') throw new HotelError('CURRENCY_UNSUPPORTED', 'V1 charges XAF only.', 422);

    const nights = nightsBetween(h.check_in, h.check_out);
    const priced = await priceRoom(r, nights);
    if (!priced.available) throw new HotelError('SOLD_OUT', 'Just sold out — try other dates.', 409);
    if (!priced.minStayOk) throw new HotelError('MIN_STAY', 'Minimum stay not met.', 422);
    const total = priced.subtotalMinor;
    const pct = await commissionPct();
    const commission = Math.round((total * pct) / 100);

    try {
      await requireKycTier({ uid, service: 'hotels', amountMinor: total, currency: 'XAF', direction: 'out' });
    } catch (err) {
      if (err instanceof KycGateError) return gateResponse(err);
      throw err;
    }

    const fdb = getDb();
    if (!fdb) throw new HotelError('DB_OFFLINE', 'Server not configured.', 503);
    const code = voucherCode();
    const walletRef = fdb.collection('wallets').doc(uid);

    await fdb.runTransaction(async (tx) => {
      const snap = await tx.get(walletRef);
      const current = Number(snap.data()?.balance ?? 0);
      if (current < total) throw new HotelError('INSUFFICIENT_FUNDS', 'Top up your EataPay wallet.', 422);
      tx.set(walletRef, { balance: FieldValue.increment(-total), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      const txRef = fdb.collection('transactions').doc();
      tx.set(txRef, {
        userId: uid, type: 'hotel_booking', amount: total, currency: 'XAF',
        ref: code, description: `Hotel stay ${h.check_in}→${h.check_out}`, status: 'completed',
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    const propId = String(r.property_id ?? '');
    let bookingId: string | null = null;
    try {
      const bookingRef = await db.collection('hotel_bookings').add({
        code,
        idempotency_key: b.idempotencyKey,
        user_uid: uid,
        property_id: propId,
        room_type_id: h.room_type_id,
        check_in: h.check_in,
        check_out: h.check_out,
        guests: h.guests,
        guest_name: b.guestName,
        guest_phone: b.guestPhone,
        guest_email: b.guestEmail ?? '',
        nights: nights.length,
        subtotal_minor: priced.subtotalMinor,
        taxes_minor: Math.round((priced.subtotalMinor * TAXES_BPS) / 10000),
        fees_minor: 0,
        total_minor: total,
        currency: 'XAF',
        commission_minor: commission,
        status: 'confirmed',
        created_at: new Date().toISOString(),
      });
      bookingId = bookingRef.id;

      const propSnap = await db.collection('hotel_properties').doc(propId).get();
      const managerUid = (propSnap.data() as { manager_uid?: string } | undefined)?.manager_uid ?? '';

      await Promise.all([
        db.collection('booking_payments').add({
          booking_id: bookingId, kind: 'charge', amount_minor: total, currency: 'XAF', reference: code,
          created_at: new Date().toISOString(),
        }),
        db.collection('booking_payments').add({
          booking_id: bookingId, kind: 'commission', amount_minor: commission, currency: 'XAF', reference: code,
          created_at: new Date().toISOString(),
        }),
        db.collection('manager_payouts').add({
          manager_uid: managerUid,
          booking_id: bookingId,
          amount_minor: total - commission,
          currency: 'XAF',
          status: 'pending',
          created_at: new Date().toISOString(),
        }),
        db.collection('booking_holds').doc(b.holdId).update({ consumed: true }),
      ]);
    } catch (err) {
      await fdb.collection('wallets').doc(uid).set(
        { balance: FieldValue.increment(total), updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      ).catch(() => {});
      throw err;
    }

    if (bookingId) {
      const bid = bookingId as string;
      runInBackground(async () => {
        try {
          const m = await import('@/lib/notify/service');
          const propSnap2 = await db.collection('hotel_properties').doc(propId).get();
          const managerUid2 = (propSnap2.data() as { manager_uid?: string } | undefined)?.manager_uid ?? '';
          await m.notifyEvent({
            event: 'booking.created', entityId: bid,
            targets: [...(managerUid2 ? [{ userId: managerUid2 }] : []), { userId: uid }],
            params: { hotel: code, dates: `${h.check_in}→${h.check_out}`, guests: h.guests },
          });
        } catch { /* best-effort */ }
      }, 'hotels/book:notify');
    }

    const bookingSnap = await db.collection('hotel_bookings').doc(bookingId as string).get();
    return NextResponse.json({ success: true, booking: { id: bookingSnap.id, ...bookingSnap.data() } });
  } catch (err) {
    if (err instanceof HotelError) return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ error: 'BOOK_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}
