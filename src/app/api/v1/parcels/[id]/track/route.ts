/**
 * GET /api/v1/parcels/{id}/track  —  Jarvis intent: PARCEL_TRACK
 *
 * Real implementation: parcel status + courier + addresses for the sender
 * (or assigned agent). Others get 404.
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
    const snap = await db.collection('parcels').doc(id).get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'NOT_FOUND' }, { status: 404 });
    const p = snap.data() as Record<string, unknown>;
    const uid = a.userId || '';
    const involved =
      String(p.userId || '') === uid ||
      String(p.agentId || p.delivery_agent_id || '') === uid ||
      a.role === 'admin';
    if (uid && !involved) return NextResponse.json({ success: false, error: 'NOT_FOUND' }, { status: 404 });
    return NextResponse.json({
      success: true,
      intent: 'PARCEL_TRACK',
      parcel_id: id,
      tracking_id: String(p.trackingId || id),
      status: String(p.status || 'requested'),
      pickup: String(p.pickupLocation || ''),
      dropoff: String(p.dropoffLocation || ''),
      agent_assigned: !!(p.agentId || p.delivery_agent_id),
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'TRACK_FAILED', message: (err as Error)?.message },
      { status: 500 }
    );
  }
}
