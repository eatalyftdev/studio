/**
 * GET /api/v1/orders/{id}/track  —  Jarvis intent: ORDER_TRACK
 *
 * Real implementation: food order status for the ordering user.
 * Non-owners get 404 (no enumeration).
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  const { id } = await ctx.params;

  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return NextResponse.json({ success: false, error: 'DB_OFFLINE' }, { status: 503 });
    const snap = await db.collection('food_orders').doc(id).get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'NOT_FOUND' }, { status: 404 });
    const o = snap.data() as Record<string, unknown>;
    if (a.userId && String(o.userId || '') !== '' && String(o.userId) !== a.userId) {
      return NextResponse.json({ success: false, error: 'NOT_FOUND' }, { status: 404 });
    }
    return NextResponse.json({
      success: true,
      intent: 'ORDER_TRACK',
      order_id: id,
      status: String(o.status || 'pending'),
      paymentStatus: String(o.paymentStatus || 'pending'),
      vendorId: String(o.vendorId || ''),
      agentId: String(o.agentId || ''),
      etaMinutes: typeof o.estimatedMinutes === 'number' ? o.estimatedMinutes : null,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'TRACK_FAILED', message: (err as Error)?.message },
      { status: 500 }
    );
  }
}
