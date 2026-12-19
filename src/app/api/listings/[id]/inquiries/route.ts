/**
 * GET /api/listings/[id]/inquiries — thread access (Phase 4).
 * Listing owner sees all threads (with inquirer uids); an inquirer sees
 * only their own thread + owner contact (unmasked by participation).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/inquiries', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const listingSnap = await db.collection('listings').doc(id).get();
  const owner = (listingSnap.data() as { owner_uid: string } | undefined)?.owner_uid;
  if (!owner) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const isOwner = owner === uid;

  let q = db.collection('listing_inquiries').where('listing_id', '==', id).orderBy('created_at', 'asc').limit(200);
  if (!isOwner) q = q.where('user_uid', '==', uid);
  const threadsSnap = await q.get();
  const threads = threadsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<Record<string, unknown>>;

  let contact: { phone: string | null; agencyName: string | null } = { phone: null, agencyName: null };
  if (threads.length > 0) {
    try {
      const realtorSnap = await db.collection('realtors').doc(owner).get();
      contact = {
        phone: (realtorSnap.data()?.phone as string) ?? null,
        agencyName: (realtorSnap.data()?.agencyName as string) ?? null,
      };
    } catch {
      // masked
    }
  }
  return NextResponse.json({ items: threads, contact: threads.length > 0 ? contact : { phone: null, agencyName: null } });
}
