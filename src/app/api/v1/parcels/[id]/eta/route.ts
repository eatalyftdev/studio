/**
 * GET /api/v1/parcels/{id}/eta  —  Jarvis intent: PARCEL_ETA
 *
 * Real implementation: live ETA when the parcel is in transit with a
 * located agent (haversine at urban speed); otherwise an honest null with
 * the reason — never a fabricated number.
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { haversineDistance } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AVG_KMH = 25;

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

    const status = String(p.status || 'requested');
    if (status === 'delivered' || status === 'settled') {
      return NextResponse.json({ success: true, intent: 'PARCEL_ETA', parcel_id: id, status, eta_min: 0, note: 'delivered' });
    }
    if (status === 'in_transit') {
      const agentId = String(p.agentId || p.delivery_agent_id || '');
      const drop = p.dropoffCoords as { latitude?: number; longitude?: number; lat?: number; lng?: number } | undefined;
      const dLat = Number(drop?.latitude ?? drop?.lat ?? NaN);
      const dLng = Number(drop?.longitude ?? drop?.lng ?? NaN);
      if (agentId && Number.isFinite(dLat) && Number.isFinite(dLng)) {
        const aSnap = await db.collection('agents').doc(agentId).get();
        const loc = (aSnap.data() as Record<string, unknown> | undefined)?.location as
          | { latitude?: number; longitude?: number; lat?: number; lng?: number } | undefined;
        const aLat = Number(loc?.latitude ?? loc?.lat ?? NaN);
        const aLng = Number(loc?.longitude ?? loc?.lng ?? NaN);
        if (Number.isFinite(aLat) && Number.isFinite(aLng)) {
          const km = haversineDistance(
            { latitude: aLat, longitude: aLng },
            { latitude: dLat, longitude: dLng }
          );
          return NextResponse.json({
            success: true, intent: 'PARCEL_ETA', parcel_id: id, status,
            eta_min: Math.max(1, Math.round((km / AVG_KMH) * 60)),
          });
        }
      }
      return NextResponse.json({
        success: true, intent: 'PARCEL_ETA', parcel_id: id, status,
        eta_min: null, note: 'courier location unavailable',
      });
    }
    return NextResponse.json({
      success: true, intent: 'PARCEL_ETA', parcel_id: id, status,
      eta_min: null, note: `not yet in transit (status: ${status})`,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'ETA_FAILED', message: (err as Error)?.message },
      { status: 500 }
    );
  }
}
