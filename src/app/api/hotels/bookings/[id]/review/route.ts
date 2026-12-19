/**
 * POST /api/hotels/bookings/[id]/review — review a COMPLETED stay only.
 * One review per booking (unique). Manager replies live in their console.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().max(120).optional(),
  body: z.string().max(2000).optional(),
});

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/hotels/review', 10, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const bookingSnap = await db.collection('hotel_bookings').doc(id).get();
  const b = bookingSnap.data() as { user_uid: string; property_id: string; status: string; completed_at: string | null; check_out: string } | undefined;
  if (!bookingSnap.exists || !b || b.user_uid !== uid) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const today = new Date().toISOString().slice(0, 10);
  const done = b.status === 'completed' || (b.check_out < today && b.status === 'checked_out');
  if (!done) return NextResponse.json({ error: 'STAY_INCOMPLETE', message: 'Reviews open after checkout.' }, { status: 422 });

  // One review per booking (unique).
  const existing = await db.collection('hotel_reviews').where('booking_id', '==', id).limit(1).get();
  if (!existing.empty) {
    return NextResponse.json({ error: 'ALREADY_REVIEWED' }, { status: 409 });
  }

  await db.collection('hotel_reviews').add({
    booking_id: id,
    property_id: b.property_id,
    user_uid: uid,
    rating: parsed.data.rating,
    title: parsed.data.title ?? '',
    body: parsed.data.body ?? '',
    status: 'live',
    created_at: new Date().toISOString(),
  });

  // Recompute property rating (bounded).
  try {
    const allSnap = await db.collection('hotel_reviews').where('property_id', '==', b.property_id).where('status', '==', 'live').limit(500).get();
    const ratings = allSnap.docs.map((d) => (d.data() as { rating: number }).rating);
    if (ratings.length > 0) {
      const avg = ratings.reduce((s, r) => s + r, 0) / ratings.length;
      await db.collection('hotel_properties').doc(b.property_id).update({ rating: Math.round(avg * 100) / 100, review_count: ratings.length });
    }
  } catch {
    // best-effort aggregates
  }
  return NextResponse.json({ success: true });
}
