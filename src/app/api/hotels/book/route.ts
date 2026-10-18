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
import { getDb } from '@/ai/firebase';
import { supabaseAdmin } from '@/lib/supabase/admin';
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
  const { data: prior } = await supabaseAdmin.from('hotel_bookings').select('id, code, status, total_minor, currency').eq('idempotency_key', b.idempotencyKey).maybeSingle();
  if (prior) return NextResponse.json({ success: true, booking: prior, duplicate: true });

  try {
    const { data: hold } = await supabaseAdmin.from('booking_holds').select('*').eq('id', b.holdId).maybeSingle();
    const h = hold as { user_uid: string; room_type_id: string; check_in: string; check_out: string; guests: number; expires_at: string; consumed: boolean } | null;
    if (!h || h.user_uid !== uid) throw new HotelError('NO_HOLD', 'Hold not found.', 404);
    if (h.consumed) throw new HotelError('HOLD_USED', 'Hold already consumed.', 409);
    if (new Date(h.expires_at).getTime() <= Date.now()) throw new HotelError('HOLD_EXPIRED', 'Hold expired — start a new search.', 410);

    const { data: room } = await supabaseAdmin.from('hotel_room_types').select('*').eq('id', h.room_type_id).maybeSingle();
    const r = room as Record<string, unknown> | null;
    if (!r) throw new HotelError('NO_ROOM', 'Room gone.', 404);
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

    const db = getDb();
    if (!db) throw new HotelError('DB_OFFLINE', 'Server not configured.', 503);
    const code = voucherCode();
    const walletRef = db.collection('wallets').doc(uid);

    // Charge wallet + create booking atomically in FirestoreTx? Booking lives
    // in Supabase — order: debit first (throws on insufficient), then insert.
    // A failed insert after debit is compensated by instant refund credit.
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(walletRef);
      const current = Number(snap.data()?.balance ?? 0);
      if (current < total) throw new HotelError('INSUFFICIENT_FUNDS', 'Top up your EataPay wallet.', 422);
      tx.set(walletRef, { balance: FieldValue.increment(-total), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      const txRef = db.collection('transactions').doc();
      tx.set(txRef, {
        userId: uid, type: 'hotel_booking', amount: total, currency: 'XAF',
        ref: code, description: `Hotel stay ${h.check_in}→${h.check_out}`, status: 'completed',
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    let bookingId: string | null = null;
    try {
      const { data: inserted, error } = await supabaseAdmin.from('hotel_bookings').insert({
        code,
        idempotency_key: b.idempotencyKey,
        user_uid: uid,
        property_id: (r as { property_id?: string }).property_id ?? (r as Record<string, unknown>).property_id,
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
      }).select('id').maybeSingle();
      if (error || !inserted) throw new Error(error?.message ?? 'Insert failed');
      bookingId = (inserted as { id: string }).id;
      const propId = String((r as Record<string, unknown>).property_id ?? '');
      const { data: propRow } = await supabaseAdmin.from('hotel_properties').select('manager_uid').eq('id', propId).maybeSingle();
      await Promise.all([
        supabaseAdmin.from('booking_payments').insert([
          { booking_id: bookingId, kind: 'charge', amount_minor: total, currency: 'XAF', reference: code },
          { booking_id: bookingId, kind: 'commission', amount_minor: commission, currency: 'XAF', reference: code },
        ]),
        supabaseAdmin.from('manager_payouts').insert({
          manager_uid: (propRow as { manager_uid: string } | null)?.manager_uid ?? '',
          booking_id: bookingId,
          amount_minor: total - commission,
          currency: 'XAF',
          status: 'pending',
        }),
        supabaseAdmin.from('booking_holds').update({ consumed: true }).eq('id', b.holdId),
      ]);
    } catch (err) {
      // Compensate the debit — guest is never charged for a failed booking.
      await db.collection('wallets').doc(uid).set(
        { balance: FieldValue.increment(total), updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      ).catch(() => {});
      throw err;
    }

    // Unified notify: manager gets booking.created instantly (+ guest inapp for multi-device sync).
    if (bookingId) {
      const bid = bookingId as string;
      runInBackground(async () => {
        try {
          const m = await import('@/lib/notify/service');
          const { data: prop } = await supabaseAdmin.from('hotel_bookings').select('property_id').eq('id', bid).maybeSingle();
          const pid = String((prop as { property_id?: string } | null)?.property_id ?? '');
          const { data: prow } = pid
            ? await supabaseAdmin.from('hotel_properties').select('manager_uid').eq('id', pid).maybeSingle()
            : { data: null };
          const managerUid = String((prow as { manager_uid?: string } | null)?.manager_uid ?? '');
          await m.notifyEvent({
            event: 'booking.created', entityId: bid,
            targets: [...(managerUid ? [{ userId: managerUid }] : []), { userId: uid }],
            params: { hotel: code, dates: `${h.check_in}→${h.check_out}`, guests: h.guests },
          });
        } catch { /* best-effort */ }
      }, 'hotels/book:notify');
    }

    const { data: booking } = await supabaseAdmin.from('hotel_bookings').select('*').eq('id', bookingId).maybeSingle();
    return NextResponse.json({ success: true, booking });
  } catch (err) {
    if (err instanceof HotelError) return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ error: 'BOOK_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}
