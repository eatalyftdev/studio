/**
 * GET    /api/saved-searches/mine — own saved searches.
 * POST   /api/saved-searches { countryCode, cityName?, kind?, maxPriceMinor? } — create.
 * DELETE /api/saved-searches?id= — remove own.
 * Matching searches get listing.live pings when a listing is approved.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CreateSchema = z.object({
  countryCode: z.string().length(2),
  cityName: z.string().min(1).max(80).optional(),
  kind: z.enum(['rent', 'sale', 'wanted', 'hotel', 'other', '']).optional(),
  maxPriceMinor: z.number().int().min(0).optional(),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });
  const snap = await db.collection('saved_searches').where('user_uid', '==', uid).orderBy('created_at', 'desc').limit(50).get();
  return NextResponse.json({ items: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/saved-searches', 20, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = CreateSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const countSnap = await db.collection('saved_searches').where('user_uid', '==', uid).count().get();
  const count = countSnap.data().count;
  if (count >= 20) return NextResponse.json({ error: 'SEARCH_CAP', message: 'Max 20 saved searches.' }, { status: 422 });

  const newRef = db.collection('saved_searches').doc();
  await newRef.set({
    user_uid: uid,
    country_code: b.countryCode.toUpperCase(),
    city_name: b.cityName ?? '',
    kind: b.kind ?? '',
    max_price_minor: b.maxPriceMinor ?? null,
    created_at: new Date().toISOString(),
  });
  return NextResponse.json({ success: true, id: newRef.id });
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (db) {
    await db.collection('saved_searches').doc(id).delete();
  }
  return NextResponse.json({ success: true });
}
