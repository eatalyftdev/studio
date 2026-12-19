/**
 * POST /api/listings/[id]/inquiries/[threadId]/reply — realtor ↔ inquirer reply (Phase 4).
 * Participants only (thread inquirer or listing owner). Marks the thread
 * answered and notifies the other side in realtime.
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({ message: z.string().trim().min(1).max(2000) });

export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ id: string; threadId: string }> },
): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/inquiries/reply', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id, threadId } = await ctx.params;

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

  const threadSnap = await db.collection('listing_inquiries').doc(threadId).get();
  const t = threadSnap.data() as { id: string; listing_id: string; user_uid: string } | undefined;
  if (!threadSnap.exists || !t || t.listing_id !== id) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const listingSnap = await db.collection('listings').doc(id).get();
  const owner = (listingSnap.data() as { owner_uid: string } | undefined)?.owner_uid;
  if (!owner) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (uid !== t.user_uid && uid !== owner) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });

  const replyRef = await db.collection('listing_inquiry_replies').add({
    listing_id: id,
    inquiry_id: threadId,
    author_uid: uid,
    message: parsed.data.message,
    created_at: new Date().toISOString(),
  });
  await db.collection('listing_inquiries').doc(threadId).update({ status: 'answered' });

  const otherSide = uid === owner ? t.user_uid : owner;
  runInBackground(async () => {
    const m = await import('@/lib/notify/listing-workflow');
    await m.emitListingEvent({
      listingId: id,
      event: 'inquiry.replied',
      extraTargets: [{ userId: otherSide }],
      params: { preview: parsed.data.message.slice(0, 120) },
    });
  }, 'listings/inquiries/reply:notify');
  return NextResponse.json({ success: true, id: replyRef.id });
}
