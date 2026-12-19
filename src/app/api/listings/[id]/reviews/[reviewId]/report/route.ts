/**
 * POST /api/listings/[id]/reviews/[reviewId]/report { reason, detail? } (Phase 4).
 * Abuse queue for fake/abusive reviews. Rate-limited. Goes to the same
 * listing_reports queue with review_id attached (admin triage in Phase 6).
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  reason: z.string().min(1).max(80),
  detail: z.string().max(1000).optional(),
});

export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string; reviewId: string }> },
): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/reviews/report', 10, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id, reviewId } = await ctx.params;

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

  const reviewSnap = await db.collection('listing_reviews').doc(reviewId).get();
  if (!reviewSnap.exists || reviewSnap.data()?.listing_id !== id) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  await db.collection('listing_reports').add({
    listing_id: id,
    review_id: reviewId,
    reporter_uid: uid,
    reason: parsed.data.reason,
    detail: parsed.data.detail ?? '',
    created_at: new Date().toISOString(),
  });
  return NextResponse.json({ success: true });
}
