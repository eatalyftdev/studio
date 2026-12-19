/**
 * GET /api/hotels/trips — guest bookings split upcoming/past/cancelled.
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
  const { allowed, resetAt } = serverRateLimit(ip, '/api/hotels/trips', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const uid = tokenResult.decoded.uid;
  const snap = await db.collection('hotel_bookings').where('user_uid', '==', uid).orderBy('check_in', 'desc').limit(100).get();
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<Record<string, unknown>>;
  const today = new Date().toISOString().slice(0, 10);
  const cancelled = rows.filter((b) => ['cancelled', 'refunded'].includes(b.status as string));
  const past = rows.filter((b) => !['cancelled', 'refunded'].includes(b.status as string) && String(b.check_out) < today);
  const upcoming = rows.filter((b) => !['cancelled', 'refunded'].includes(b.status as string) && String(b.check_out) >= today);
  return NextResponse.json({ upcoming, past, cancelled });
}
