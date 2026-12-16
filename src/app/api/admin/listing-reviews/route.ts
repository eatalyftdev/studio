/**
 * POST /api/admin/listing-reviews { id, decision: approve|reject } (Phase 4).
 * Review moderation. Approve recomputes the listing aggregates
 * (rating_avg/rating_count over approved reviews). Permission: content.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  id: z.string().uuid(),
  decision: z.enum(['approve', 'reject']),
});

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const reviewRef = db.collection('listing_reviews').doc(parsed.data.id);
  const reviewSnap = await reviewRef.get();
  if (!reviewSnap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const review = reviewSnap.data() as Record<string, unknown>;
  const listingId = review.listing_id as string;

  const newStatus = parsed.data.decision === 'approve' ? 'approved' : 'rejected';
  await reviewRef.update({ status: newStatus });

  // Recompute aggregates (approved only — hidden until ≥1).
  const reviewsSnap = await db.collection('listing_reviews')
    .where('listing_id', '==', listingId)
    .where('status', '==', 'approved')
    .get();
  const stars = reviewsSnap.docs.map((d) => (d.data() as Record<string, unknown>).stars as number);
  await db.collection('listings').doc(listingId).update({
    rating_avg: stars.length > 0 ? Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 100) / 100 : 0,
    rating_count: stars.length,
  });

  try {
    await writeAdminAuditLog({
      actorUid: auth.uid,
      action: `listing_reviews:${parsed.data.decision}`,
      targetType: 'listing_review',
      targetId: parsed.data.id,
      details: { listingId, decision: parsed.data.decision },
    });
  } catch {
    // best-effort
  }

  return NextResponse.json({ success: true, decision: parsed.data.decision });
}, 'content');

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
}
