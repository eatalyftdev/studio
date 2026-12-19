/**
 * POST   /api/listings/[id]/save — follow a listing (price-drop + live pings).
 * DELETE /api/listings/[id]/save — unfollow.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/save', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const liveSnap = await db.collection('listings').doc(id).get();
  if (!liveSnap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const live = liveSnap.data() as { owner_uid: string } | undefined;
  if (live?.owner_uid === uid) return NextResponse.json({ error: 'OWN_LISTING' }, { status: 400 });

  await db.collection('listing_saves').doc(`${uid}_${id}`).set({ user_uid: uid, listing_id: id }, { merge: true });
  return NextResponse.json({ success: true, saved: true });
}

export async function DELETE(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;
  const db = getAdminFirestore();
  if (db) {
    await db.collection('listing_saves').doc(`${uid}_${id}`).delete();
  }
  return NextResponse.json({ success: true, saved: false });
}
