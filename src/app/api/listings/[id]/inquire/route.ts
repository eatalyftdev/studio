/**
 * POST /api/listings/[id]/inquire — open an inquiry thread (Phase 4).
 * Any signed-in user. Owner contact is revealed ONLY inside inquiry threads
 * the caller participates in (masked until first inquiry, per spec).
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  message: z.string().trim().min(1).max(2000),
  attachments: z.array(z.string().url().max(500)).max(5).optional(),
});

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/inquire', 20, 60_000);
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

  const listingSnap = await db.collection('listings').doc(id).get();
  const l = listingSnap.data() as { id: string; owner_uid: string; status: string; inquiries: number } | undefined;
  if (!listingSnap.exists || !l || l.status !== 'live') return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (l.owner_uid === uid) return NextResponse.json({ error: 'OWN_LISTING' }, { status: 400 });

  const rowRef = await db.collection('listing_inquiries').add({
    listing_id: id,
    user_uid: uid,
    message: parsed.data.message,
    attachments: parsed.data.attachments ?? [],
    status: 'open',
    created_at: new Date().toISOString(),
  });
  await db.collection('listings').doc(id).update({ inquiries: (l.inquiries ?? 0) + 1 });

  runInBackground(async () => {
    const m = await import('@/lib/notify/listing-workflow');
    await m.emitListingEvent({ listingId: id, event: 'inquiry.created', params: { name: 'A buyer' } });
  }, 'listings/inquire:notify');

  let contact: { phone: string | null; agencyName: string | null } = { phone: null, agencyName: null };
  try {
    const realtorSnap = await db.collection('realtors').doc(l.owner_uid).get();
    contact = {
      phone: (realtorSnap.data()?.phone as string) ?? null,
      agencyName: (realtorSnap.data()?.agencyName as string) ?? null,
    };
  } catch {
    // masked
  }
  return NextResponse.json({ success: true, id: rowRef.id, contact });
}
