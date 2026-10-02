export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/withdrawals/mine?limit=50 — the caller's own withdrawals,
 * newest first. Auth required; callers only ever see their own rows.
 */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/withdrawals/mine', 60, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 50) || 50, 1), 100);
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const snap = await db
    .collection('withdrawals')
    .where('userId', '==', auth.decoded.uid)
    .orderBy('createdAt', 'desc')
    .limit(limit)
    .get();

  const items = snap.docs.map((d) => {
    const w = d.data() as Record<string, unknown>;
    return {
      reference: d.id,
      amount: w.amount ?? null,
      fee: w.fee ?? null,
      net: w.net ?? null,
      currency: w.currency ?? 'XAF',
      network: w.network ?? null,
      destinationMasked: String(w.destinationNumber ?? '').replace(/(\d{3})\d+(\d{2})$/, '$1****$2'),
      status: w.status ?? null,
      providerReference: w.providerReference ?? null,
      createdAt: w.createdAt ?? null,
    };
  });
  return NextResponse.json({ items });
}
