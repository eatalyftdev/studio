/**
 * POST /api/hotels/bookings/[id]/review — review a COMPLETED stay only.
 * One review per booking (unique). Manager replies live in their console.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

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

  const { data: booking } = await supabaseAdmin.from('hotel_bookings').select('user_uid, property_id, status, completed_at, check_out').eq('id', id).maybeSingle();
  const b = booking as { user_uid: string; property_id: string; status: string; completed_at: string | null; check_out: string } | null;
  if (!b || b.user_uid !== uid) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const done = b.status === 'completed' || (b.check_out < new Date().toISOString().slice(0, 10) && b.status === 'checked_out');
  if (!done) return NextResponse.json({ error: 'STAY_INCOMPLETE', message: 'Reviews open after checkout.' }, { status: 422 });

  const { error } = await supabaseAdmin.from('hotel_reviews').insert({
    booking_id: id,
    property_id: b.property_id,
    user_uid: uid,
    rating: parsed.data.rating,
    title: parsed.data.title ?? '',
    body: parsed.data.body ?? '',
  });
  if (error) {
    if (error.message.includes('duplicate') || error.message.includes('unique')) {
      return NextResponse.json({ error: 'ALREADY_REVIEWED' }, { status: 409 });
    }
    return NextResponse.json({ error: 'REVIEW_FAILED', message: error.message }, { status: 500 });
  }
  // Recompute property rating (bounded).
  try {
    const { data: all } = await supabaseAdmin.from('hotel_reviews').select('rating').eq('property_id', b.property_id).eq('status', 'live').limit(500);
    const ratings = ((all ?? []) as Array<{ rating: number }>).map((r) => r.rating);
    if (ratings.length > 0) {
      const avg = ratings.reduce((s, r) => s + r, 0) / ratings.length;
      await supabaseAdmin.from('hotel_properties').update({ rating: Math.round(avg * 100) / 100, review_count: ratings.length }).eq('id', b.property_id);
    }
  } catch {
    // best-effort aggregates
  }
  return NextResponse.json({ success: true });
}
