/**
 * GET /api/v1/rides/nearby?lat=…&lng=…&limit=5  —  Jarvis intent: NEARBY_DRIVERS
 *
 * Available online drivers ranked by distance. Returns distances + ETAs
 * only — never live coordinates or personal details.
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { haversineDistance } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AVG_KMH = 25;

export async function GET(req: NextRequest) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  const url = new URL(req.url);
  const lat = Number(url.searchParams.get('lat'));
  const lng = Number(url.searchParams.get('lng'));
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 5) || 5, 1), 10);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json({ success: false, error: 'lat and lng are required' }, { status: 400 });
  }

  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return NextResponse.json({ success: false, error: 'DB_OFFLINE' }, { status: 503 });
    const snap = await db
      .collection('drivers')
      .where('isOnline', '==', true)
      .where('availability', '==', 'available')
      .limit(50)
      .get();
    const ranked = snap.docs
      .map((d) => {
        const v = d.data() as Record<string, unknown>;
        const loc = v.location as { latitude?: number; longitude?: number; lat?: number; lng?: number } | undefined;
        const dLat = Number(loc?.latitude ?? loc?.lat ?? NaN);
        const dLng = Number(loc?.longitude ?? loc?.lng ?? NaN);
        if (!Number.isFinite(dLat) || !Number.isFinite(dLng)) return null;
        const km = haversineDistance(
          { latitude: lat, longitude: lng },
          { latitude: dLat, longitude: dLng }
        );
        return { driver_id: d.id, distance_km: Math.round(km * 10) / 10, eta_min: Math.max(1, Math.round((km / AVG_KMH) * 60)) };
      })
      .filter((v): v is { driver_id: string; distance_km: number; eta_min: number } => v !== null)
      .sort((x, y) => x.distance_km - y.distance_km)
      .slice(0, limit);
    return NextResponse.json({ success: true, intent: 'NEARBY_DRIVERS', count: ranked.length, drivers: ranked });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'NEARBY_FAILED', message: (err as Error)?.message },
      { status: 500 }
    );
  }
}
