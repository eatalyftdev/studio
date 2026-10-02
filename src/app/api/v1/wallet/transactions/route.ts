/**
 * GET /api/v1/wallet/transactions?user_id=…&limit=20
 *
 * Real implementation: the user's own transaction mirror
 * (users/{uid}/transactions), newest first.
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisBadRequest } from '@/lib/jarvis-stub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  const url = new URL(req.url);
  const userId = url.searchParams.get('user_id') || a.userId;
  if (!userId) return jarvisBadRequest('user_id required');
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 20) || 20, 1), 50);

  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return NextResponse.json({ success: false, error: 'DB_OFFLINE' }, { status: 503 });
    const snap = await db
      .collection('users').doc(userId).collection('transactions')
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();
    const items = snap.docs.map((d) => {
      const t = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        type: t.type ?? null,
        category: t.category ?? null,
        amount: t.amount ?? null,
        currency: t.currency ?? 'XAF',
        status: t.status ?? null,
        description: t.description ?? null,
        createdAt: t.createdAt ?? null,
      };
    });
    return NextResponse.json({ success: true, intent: 'WALLET_TRANSACTIONS', transactions: items });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'TX_FAILED', message: (err as Error)?.message },
      { status: 500 }
    );
  }
}
