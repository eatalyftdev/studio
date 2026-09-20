/**
 * GET /api/wallet/balances — Per-currency wallet balances (minor units).
 *
 * Returns the legacy XAF-major balance plus every `balances/{CODE}` doc so
 * clients can render a multi-currency wallet without extra round-trips.
 *
 * @security Firebase Bearer token required. userId comes from verified token.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { verifyToken, getClientIp, serverRateLimit, rateLimitResponse, handleCors } from '@/lib/api-auth';
import { listCurrencyBalances } from '@/lib/fx/wallets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/wallet/balances', 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const userId = auth.decoded.uid;

  try {
    const db = getDb();
    if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

    const [walletSnap, balances] = await Promise.all([
      db.collection('wallets').doc(userId).get(),
      listCurrencyBalances(userId),
    ]);
    const legacy = walletSnap.exists ? (walletSnap.data() ?? {}) : {};

    return NextResponse.json({
      base: 'XAF',
      legacyBalanceXaf: legacy.balance ?? 0,
      balances,
    });
  } catch (err) {
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: (err as Error)?.message ?? 'Could not load balances.' },
      { status: 500 },
    );
  }
}
