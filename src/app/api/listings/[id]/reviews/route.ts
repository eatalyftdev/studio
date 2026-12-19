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
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const { id } = await ctx.params;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const snap = await db.collection('listing_reviews')
    .where('listing_id', '==', id)
    .where('status', '==', 'approved')
    .orderBy('created_at', 'desc')
    .limit(50)
    .get();
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<{ id: string; user_uid: string; stars: number; comment: string; created_at: string }>;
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

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const listingSnap = await db.collection('listings').doc(id).get();
  const l = listingSnap.data() as { owner_uid: string; status: string } | undefined;
  if (!listingSnap.exists || !l || l.status !== 'live') return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (l.owner_uid === uid) return NextResponse.json({ error: 'OWN_LISTING' }, { status: 400 });

  // Eligibility: a COMPLETED viewing for this (listing, user). No interaction → no review.
  let viewingOk = false;
  let viewingId: string | null = null;
  if (parsed.data.viewingId) {
    const vSnap = await db.collection('listing_viewings')
      .where('id', '==', parsed.data.viewingId)
      .where('listing_id', '==', id)
      .where('user_uid', '==', uid)
      .where('status', '==', 'done')
      .limit(1)
      .get();
    if (!vSnap.empty) {
      viewingOk = true;
      viewingId = vSnap.docs[0].id;
    }
  } else {
    const vSnap = await db.collection('listing_viewings')
      .where('listing_id', '==', id)
      .where('user_uid', '==', uid)
      .where('status', '==', 'done')
      .limit(1)
      .get();
    if (!vSnap.empty) {
      viewingOk = true;
      viewingId = vSnap.docs[0].id;
    }
  }
  if (!viewingOk) {
    return NextResponse.json({ error: 'NO_INTERACTION', message: 'Reviews require a completed viewing.' }, { status: 403 });
  }

  // Prevent duplicate review by same user on same listing.
  const existing = await db.collection('listing_reviews')
    .where('listing_id', '==', id)
    .where('user_uid', '==', uid)
    .limit(1)
    .get();
  if (!existing.empty) {
    return NextResponse.json({ error: 'ALREADY_REVIEWED' }, { status: 409 });
  }

  const ref = await db.collection('listing_reviews').add({
    listing_id: id,
    user_uid: uid,
    stars: parsed.data.stars,
    comment: parsed.data.comment ?? '',
    viewing_id: viewingId,
    status: 'pending',
    created_at: new Date().toISOString(),
  });

  runInBackground(async () => {
    const m = await import('@/lib/notify/listing-workflow');
    await m.emitListingEvent({ listingId: id, event: 'review.created', params: { stars: parsed.data.stars, preview: (parsed.data.comment ?? '').slice(0, 120) } });
  }, 'listings/reviews:notify');
  return NextResponse.json({ success: true, id: ref.id, status: 'pending' });
}
