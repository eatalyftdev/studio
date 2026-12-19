/**
 * POST /api/listings/[id]/viewings — schedule a viewing { scheduled_at }.
 * Any signed-in user, future dates only, rate-limited. Reminders are
 * picked up by the notification scheduler (reminder_sent flag).
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ViewingSchema = z.object({
  scheduled_at: z.string().datetime(),
});

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/viewings', 20, 60_000);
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
  const parsed = ViewingSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  if (new Date(parsed.data.scheduled_at).getTime() <= Date.now()) {
    return NextResponse.json({ error: 'PAST_DATE' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const liveSnap = await db.collection('listings').doc(id).get();
  if (!liveSnap.exists || liveSnap.data()?.status !== 'live') {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  const newRef = db.collection('listing_viewings').doc();
  await newRef.set({
    listing_id: id,
    user_uid: uid,
    scheduled_at: parsed.data.scheduled_at,
    created_at: new Date().toISOString(),
  });
  // Unified notify: realtor gets viewing.requested instantly. Fire-and-forget.
  runInBackground(async () => {
    const m = await import('@/lib/notify/listing-workflow');
    await m.emitListingEvent({ listingId: id, event: 'viewing.requested', params: { slot: parsed.data.scheduled_at } });
  }, 'listings/viewings:notify');
  return NextResponse.json({ success: true, id: newRef.id });
}
