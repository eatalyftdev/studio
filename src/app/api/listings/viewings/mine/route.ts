/**
 * GET /api/listings/viewings/mine — upcoming viewings on the caller's
 * listings (owner). Powers realtor calendars + reminder counts.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/viewings/mine', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const mineSnap = await db.collection('listings').where('owner_uid', '==', uid).limit(200).get();
  const ids = mineSnap.docs.map((d) => d.id);
  if (ids.length === 0) return NextResponse.json({ items: [] });

  const now = new Date().toISOString();
  const viewingsSnap = await db.collection('listing_viewings')
    .where('listing_id', 'in', ids.slice(0, 10))
    .where('scheduled_at', '>=', now)
    .orderBy('scheduled_at', 'asc')
    .limit(100)
    .get();
  const items = viewingsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return NextResponse.json({ items });
}
