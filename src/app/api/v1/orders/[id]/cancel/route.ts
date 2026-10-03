/**
 * POST /api/v1/orders/{id}/cancel  —  Jarvis intent: ORDER_CANCEL
 *
 * Real implementation: owner-only cancellation before preparation
 * (status pending/confirmed). Later states need support.
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisBadRequest } from '@/lib/jarvis-stub';
import { consumeJarvisQuota } from '@/lib/jarvis-rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CANCELLABLE = new Set(['pending', 'confirmed']);

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  let body: unknown = {};
  try { body = await req.json(); } catch { body = {}; }
  const userId = (body as { user_id?: string })?.user_id || a.userId;
  if (!userId) return jarvisBadRequest('user_id required');
  const q = await consumeJarvisQuota(userId);
  if (!q.success) return jarvisBadRequest(`Rate limit exceeded; retry in ${q.retryAfter}s`);
  const { id } = await ctx.params;

  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return NextResponse.json({ success: false, error: 'DB_OFFLINE' }, { status: 503 });
    const ref = db.collection('food_orders').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'NOT_FOUND' }, { status: 404 });
    const o = snap.data() as Record<string, unknown>;
    if (String(o.userId || '') !== userId) {
      return NextResponse.json({ success: false, error: 'NOT_FOUND' }, { status: 404 });
    }
    const status = String(o.status || 'pending');
    if (!CANCELLABLE.has(status)) {
      return NextResponse.json(
        { success: false, error: 'TOO_LATE', message: `Order is already ${status}; contact support to cancel.` },
        { status: 422 }
      );
    }
    await ref.update({ status: 'cancelled', cancelledAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    await db.collection('audits').add({
      action: 'food_order_cancelled', orderId: id, userId, via: 'jarvis',
      timestamp: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ success: true, intent: 'ORDER_CANCEL', order_id: id, status: 'cancelled' });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'CANCEL_FAILED', message: (err as Error)?.message },
      { status: 500 }
    );
  }
}
