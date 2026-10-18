/**
 * GET  /api/listings/[id]/reviews — approved reviews + aggregate.
 *   Hidden until ≥1 approved review ({ rated: false, items: [] }).
 * POST /api/listings/[id]/reviews { stars, comment?, viewingId? } — real interactions only:
 *   a completed viewing (status done) for this (listing, user). One per user
 *   (409). Starts `pending` (moderation); approval flips aggregates.
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const { id } = await ctx.params;
  const { data, error } = await supabaseAdmin
    .from('listing_reviews')
    .select('id, user_uid, stars, comment, created_at')
    .eq('listing_id', id)
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) return NextResponse.json({ error: 'REVIEWS_FAILED', message: error.message }, { status: 500 });
  const items = (data ?? []) as Array<{ id: string; user_uid: string; stars: number; comment: string; created_at: string }>;
  if (items.length === 0) return NextResponse.json({ rated: false, items: [] });
  const breakdown: Record<string, number> = { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 };
  let sum = 0;
  for (const r of items) {
    sum += r.stars;
    breakdown[String(r.stars)] = (breakdown[String(r.stars)] ?? 0) + 1;
  }
  return NextResponse.json({
    rated: true,
    avg: Math.round((sum / items.length) * 100) / 100,
    count: items.length,
    breakdown,
    items: items.map((r) => ({ ...r, user_uid: `${r.user_uid.slice(0, 4)}•••` })),
  });
}

const PostSchema = z.object({
  stars: z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
  viewingId: z.string().uuid().optional(),
});

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/reviews', 10, 60_000);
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
  const parsed = PostSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const { data: listing } = await supabaseAdmin.from('listings').select('id, owner_uid, status').eq('id', id).maybeSingle();
  const l = listing as { owner_uid: string; status: string } | null;
  if (!l) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (l.owner_uid === uid) return NextResponse.json({ error: 'OWN_LISTING' }, { status: 400 });

  // Eligibility: a COMPLETED viewing for this (listing, user). No interaction → no review.
  let viewingOk = false;
  let viewingId: string | null = null;
  if (parsed.data.viewingId) {
    const { data: v } = await supabaseAdmin
      .from('listing_viewings')
      .select('id')
      .eq('id', parsed.data.viewingId)
      .eq('listing_id', id)
      .eq('user_uid', uid)
      .eq('status', 'done')
      .maybeSingle();
    if (v) {
      viewingOk = true;
      viewingId = (v as { id: string }).id;
    }
  } else {
    const { data: v } = await supabaseAdmin
      .from('listing_viewings')
      .select('id')
      .eq('listing_id', id)
      .eq('user_uid', uid)
      .eq('status', 'done')
      .limit(1)
      .maybeSingle();
    if (v) {
      viewingOk = true;
      viewingId = (v as { id: string }).id;
    }
  }
  if (!viewingOk) {
    return NextResponse.json({ error: 'NO_INTERACTION', message: 'Reviews require a completed viewing.' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin.from('listing_reviews').insert({
    listing_id: id,
    user_uid: uid,
    stars: parsed.data.stars,
    comment: parsed.data.comment ?? '',
    viewing_id: viewingId,
    status: 'pending',
  }).select('id').maybeSingle();
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'ALREADY_REVIEWED' }, { status: 409 });
    return NextResponse.json({ error: 'REVIEW_FAILED', message: error.message }, { status: 500 });
  }

  // Notify the realtor (moderation pending — no public display yet).
  runInBackground(async () => {
    const m = await import('@/lib/notify/listing-workflow');
    await m.emitListingEvent({ listingId: id, event: 'review.created', params: { stars: parsed.data.stars, preview: (parsed.data.comment ?? '').slice(0, 120) } });
  }, 'listings/reviews:notify');
  return NextResponse.json({ success: true, id: (data as { id: string }).id, status: 'pending' });
}
