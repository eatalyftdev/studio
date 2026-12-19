/**
 * GET /api/realtors/[uid]/rating — realtor aggregate (Phase 4).
 * Average + count across APPROVED reviews on their listings.
 * { rated: false } until ≥1 approved review (no fake ratings).
 */
import { NextRequest, NextResponse } from 'next/server';
import { handleCors } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, ctx: { params: Promise<{ uid: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const { uid } = await ctx.params;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const listingsSnap = await db.collection('listings').where('owner_uid', '==', uid).limit(500).get();
  const ids = listingsSnap.docs.map((d) => d.id);
  if (ids.length === 0) return NextResponse.json({ rated: false, avg: 0, count: 0 });

  const reviewsSnap = await db.collection('listing_reviews')
    .where('listing_id', 'in', ids.slice(0, 10))
    .where('status', '==', 'approved')
    .get();
  const rows = reviewsSnap.docs.map((d) => d.data() as { stars: number });
  if (rows.length === 0) return NextResponse.json({ rated: false, avg: 0, count: 0 });
  const sum = rows.reduce((a, r) => a + r.stars, 0);
  return NextResponse.json({ rated: true, avg: Math.round((sum / rows.length) * 100) / 100, count: rows.length });
}
