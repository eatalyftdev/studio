/**
 * GET /api/v1/rides/{id}/status  —  Jarvis intent: RIDE_STATUS
 *
 * Real implementation: ride status for the rider (or assigned driver).
 * Others get 404 (no enumeration).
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
    const snap = await db.collection('rides').doc(id).get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'NOT_FOUND' }, { status: 404 });
    const r = snap.data() as Record<string, unknown>;
    const uid = a.userId || '';
    const involved = String(r.userId || '') === uid || String(r.driverId || '') === uid || a.role === 'admin';
    if (uid && !involved) return NextResponse.json({ success: false, error: 'NOT_FOUND' }, { status: 404 });
    return NextResponse.json({
      success: true,
      intent: 'RIDE_STATUS',
      ride_id: id,
      status: String(r.status || 'searching'),
      driverId: r.driverId ?? null,
      fare: Number(r.fare ?? r.totalCharge ?? 0),
      etaMinutes: typeof r.etaMinutes === 'number' ? r.etaMinutes : null,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'STATUS_FAILED', message: (err as Error)?.message },
      { status: 500 }
    );
  }
}
