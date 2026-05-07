/**
 * GET /api/v1/wallet/balance?user_id=usr_…  —  EataPay balance
 *
 * Reads the canonical `wallets/{userId}.balance` document used by the rest
 * of the Eatalyft backend (transfer/credit/debit routes all share this
 * source of truth). Currency is XAF.
 *
 * Optionally accepts user_id from `X-User-Id` header (Bridge convention)
 * when the query param is omitted.
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */

import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { getDb } from '@/ai/firebase';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const ctx = guardJarvisRequest(req);
  if ('response' in ctx) return ctx.response;

  const userId =
    new URL(req.url).searchParams.get('user_id')?.trim() ||
    ctx.userId ||
    '';
  if (!userId) {
    return NextResponse.json(
      { success: false, error: 'user_id is required (query param or X-User-Id header)' },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const walletSnap = await db.collection('wallets').doc(userId).get();
    if (!walletSnap.exists) {
      return NextResponse.json({
        success: true,
        user_id: userId,
        balance_xaf: 0,
        currency: 'XAF',
        last_transaction: null,
      });
    }
    const w = walletSnap.data() as Record<string, unknown>;
    const balance = typeof w.balance === 'number' ? w.balance : 0;

    let lastTx: Record<string, unknown> | null = null;
    try {
      const txSnap = await db
        .collection('wallets').doc(userId)
        .collection('transactions')
        .orderBy('createdAt', 'desc')
        .limit(1)
        .get();
      if (!txSnap.empty) {
        const t = txSnap.docs[0].data();
        lastTx = {
          amount_xaf: typeof t.amount === 'number' ? t.amount : null,
          type: t.type ?? null,
          date: t.createdAt?.toDate?.()?.toISOString?.() ?? null,
        };
      }
    } catch { /* sub-collection may not exist */ }

    return NextResponse.json({
      success: true,
      user_id: userId,
      balance_xaf: balance,
      currency: 'XAF',
      last_transaction: lastTx,
    });
  } catch (err) {
    logger.error('[v1/wallet/balance] read failed', { extra: { error: err instanceof Error ? err.message : String(err) } });
    return NextResponse.json(
      { success: false, error: 'balance read failed' },
      { status: 500 },
    );
  }
}
