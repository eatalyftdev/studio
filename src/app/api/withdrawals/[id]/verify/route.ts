export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { verifyWithdrawal } from '@/lib/withdrawals/service';
import { logger } from '@/lib/server-logger';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/withdrawals/[id]/verify — poll provider truth for a processing
 * withdrawal. Owner or admin only. completed is written ONLY after
 * retrieveTransfer() confirms; provider failure auto-reverses to the wallet.
 */
export async function GET(request: NextRequest, ctx: Ctx) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/withdrawals/verify', 20, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const { id } = await ctx.params;

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const snap = await db.collection('withdrawals').doc(id).get();
  if (!snap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const w = snap.data() as Record<string, unknown>;

  const { getAuth } = await import('@/ai/firebase');
  const rec = await getAuth().getUser(auth.decoded.uid).catch(() => null);
  const role = String((rec?.customClaims as { role?: unknown } | undefined)?.role || '');
  const admin = ['admin', 'super_admin', 'superadmin'].includes(role);
  if (String(w.userId) !== auth.decoded.uid && !admin) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  try {
    const out = await verifyWithdrawal(id, auth.decoded.uid);
    return NextResponse.json(out);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Verify failed.';
    logger.error('withdrawal verify failed', { userId: auth.decoded.uid, extra: { id, err: message } });
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
