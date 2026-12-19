/**
 * GET /api/hotels/[id] — property detail + rooms (+ dated rates when
 * checkIn/checkOut/guests given) + live reviews (Phase 5, public).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { nightsBetween, priceRoom } from '@/lib/hotels';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/hotels/detail', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const { id } = await ctx.params;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const propSnap = await db.collection('hotel_properties').doc(id).get();
  if (!propSnap.exists || propSnap.data()?.status !== 'live') {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }
  const prop = propSnap.data();
  const p = request.nextUrl.searchParams;
  const checkIn = p.get('checkIn') || '';
  const checkOut = p.get('checkOut') || '';
  const guests = Math.min(Math.max(Number(p.get('guests') ?? 1), 1), 16);

  const roomsSnap = await db.collection('hotel_room_types').where('property_id', '==', id).where('is_active', '==', true).get();
  let priced: Array<Record<string, unknown>> = roomsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  if (checkIn && checkOut) {
    try {
      const nights = nightsBetween(checkIn, checkOut);
      priced = [];
      for (const r of roomsSnap.docs) {
        const room = { id: r.id, ...r.data() } as Record<string, unknown>;
        if (Number(room.capacity ?? 1) < guests) continue;
        const pr = await priceRoom(room, nights);
        priced.push({ ...pr.room, nightly: pr.nightly, subtotalMinor: pr.subtotalMinor, available: pr.available, minStayOk: pr.minStayOk });
      }
    } catch {
      return NextResponse.json({ error: 'BAD_DATES' }, { status: 400 });
    }
  }
  const reviewsSnap = await db.collection('hotel_reviews').where('property_id', '==', id).where('status', '==', 'live').orderBy('created_at', 'desc').limit(20).get();
  const reviews = reviewsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const policiesSnap = await db.collection('hotel_cancellation_policies').where('property_id', '==', id).orderBy('hours_before', 'desc').get();
  const policies = policiesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return NextResponse.json({ property: prop, rooms: priced, reviews: reviews ?? [], cancellationPolicies: policies ?? [] });
}
