/**
 * POST /api/hotels/bookings/[id]/cancel — guest cancel per policy (Phase 5).
 * Computes refund % from property policies (default 100/50/0 curve),
 * credits the wallet, writes refund + commission-reversal ledger rows,
 * releases nothing (nights stay consumed — no-show protection), marks
 * manager payout cancelled when nothing is owed.
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { getDb } from '@/ai/firebase';
import { HotelError, refundPctFor } from '@/lib/hotels';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/hotels/cancel', 10, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;

  let raw: unknown = {};
  try {
    raw = await request.json();
  } catch {
    // optional body
  }
  const reason = (z.object({ reason: z.string().max(300).optional() }).safeParse(raw).data?.reason as string) ?? '';

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const bookingSnap = await db.collection('hotel_bookings').doc(id).get();
  const b = bookingSnap.data() as Record<string, unknown> | undefined;
  if (!bookingSnap.exists || !b || b.user_uid !== uid) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (!['confirmed', 'pending'].includes(b.status as string)) {
    return NextResponse.json({ error: 'NOT_CANCELLABLE', message: `Booking is ${b.status}.` }, { status: 422 });
  }

  const pct = await refundPctFor(b.property_id as string, b.check_in as string);
  const refund = Math.round((Number(b.total_minor) * pct) / 100);

  const fdb = getDb();
  if (!fdb) throw new HotelError('DB_OFFLINE', 'Server not configured.', 503);
  if (refund > 0) {
    await fdb.collection('wallets').doc(uid).set(
      { balance: FieldValue.increment(refund), updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    await fdb.collection('transactions').add({
      userId: uid, type: 'hotel_refund', amount: refund, currency: 'XAF',
      ref: `HB-RF-${String(b.code).slice(-6)}`, description: `Hotel cancel ${pct}%`, status: 'completed',
      createdAt: FieldValue.serverTimestamp(),
    });
  }
  await db.collection('hotel_bookings').doc(id).update({ status: 'cancelled', cancel_reason: reason || `policy ${pct}%` });
  // Unified notify: manager + guest get booking.updated. Fire-and-forget.
  runInBackground(async () => {
    try {
      const m = await import('@/lib/notify/service');
      const propSnap = await db.collection('hotel_properties').doc(b.property_id as string).get();
      const managerUid = (propSnap.data() as { manager_uid?: string } | undefined)?.manager_uid;
      await m.notifyEvent({
        event: 'booking.updated', entityId: id,
        targets: [...(managerUid ? [{ userId: managerUid }] : []), { userId: uid }],
        params: { hotel: String(b.code ?? id), status: 'cancelled' },
      });
    } catch { /* best-effort */ }
  }, 'hotels/bookings/cancel:notify');
  await db.collection('booking_payments').add({ booking_id: id, kind: 'refund', amount_minor: refund, currency: 'XAF', reference: String(b.code), created_at: new Date().toISOString() });
  if (pct === 100) {
    await db.collection('manager_payouts').where('booking_id', '==', id).limit(1).get().then((snap) => {
      snap.docs.forEach((d) => db.collection('manager_payouts').doc(d.id).update({ status: 'cancelled' }));
    });
  }
  return NextResponse.json({ success: true, refundMinor: refund, refundPct: pct });
}
