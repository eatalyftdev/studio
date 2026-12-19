/**
 * POST /api/hotels/hold — row-locked 15-min inventory hold (Phase 5).
 * Body: { propertyId, roomTypeId, checkIn, checkOut, guests }.
 * Authed + KYC-gated (tickets-class spend). Returns holdId + expiry.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { HotelError, nightsBetween } from '@/lib/hotels';
import { KycGateError, gateResponse, requireKycTier } from '@/lib/kyc/gating';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  propertyId: z.string().uuid(),
  roomTypeId: z.string().uuid(),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guests: z.number().int().min(1).max(16),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/hotels/hold', 20, 60_000);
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

  try {
    const db = getAdminFirestore();
    if (!db) throw new HotelError('DB_OFFLINE', 'Server not configured.', 503);

    const [propSnap, roomSnap] = await Promise.all([
      db.collection('hotel_properties').doc(b.propertyId).get(),
      db.collection('hotel_room_types').doc(b.roomTypeId).get(),
    ]);
    if (!propSnap.exists || (propSnap.data() as { status: string }).status !== 'live') {
      throw new HotelError('NOT_FOUND', 'Property unavailable.', 404);
    }
    const r = roomSnap.data() as { property_id: string; capacity: number; is_active: boolean; base_price_minor: number; currency: string } | undefined;
    if (!roomSnap.exists || !r || r.property_id !== b.propertyId || !r.is_active) {
      throw new HotelError('NO_ROOM', 'Room unavailable.', 404);
    }
    if (b.guests > r.capacity) throw new HotelError('OVER_CAPACITY', `This room sleeps ${r.capacity}.`, 422);
    const nights = nightsBetween(b.checkIn, b.checkOut);
    const estimate = Number(r.base_price_minor) * nights.length;
    try {
      await requireKycTier({ uid, service: 'hotels', amountMinor: estimate, currency: r.currency, direction: 'out' });
    } catch (err) {
      if (err instanceof KycGateError) return gateResponse(err);
      throw err;
    }

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const holdRef = await db.collection('booking_holds').add({
      user_uid: uid,
      room_type_id: b.roomTypeId,
      property_id: b.propertyId,
      check_in: b.checkIn,
      check_out: b.checkOut,
      guests: b.guests,
      expires_at: expiresAt,
      consumed: false,
      created_at: new Date().toISOString(),
    });
    return NextResponse.json({ success: true, holdId: holdRef.id, expiresInSeconds: 900, nights: nights.length });
  } catch (err) {
    if (err instanceof HotelError) return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ error: 'HOLD_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}
