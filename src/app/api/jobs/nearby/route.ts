import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { haversineDistance } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_RADIUS_KM = 20;

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  const token = authHeader?.split('Bearer ')[1];

  if (!token) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const db = getDb();
  const auth = getAuth();
  if (!db || !auth) {
    return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });
  }

  try {
    await auth.verifyIdToken(token);

    const url = new URL(request.url);
    const lat = parseFloat(url.searchParams.get('lat') || '');
    const lng = parseFloat(url.searchParams.get('lng') || '');
    const radius = parseFloat(url.searchParams.get('radius') || String(DEFAULT_RADIUS_KM));
    const types = (url.searchParams.get('types') || 'ride,food,parcel,service').split(',');

    if (!isFinite(lat) || !isFinite(lng)) {
      return NextResponse.json({ error: 'INVALID_COORDS' }, { status: 400 });
    }

    const results: { type: string; id: string; distanceKm: number; data: any }[] = [];

    // Fetch jobs from relevant collections in parallel
    const fetchPromises: Promise<void>[] = [];

    if (types.includes('ride')) {
      fetchPromises.push((async () => {
        const snap = await db.collection('rides')
          .where('status', 'in', ['searching', 'pending'])
          .orderBy('createdAt', 'desc')
          .limit(50)
          .get();
        for (const doc of snap.docs) {
          const data = doc.data();
          const coords = data.pickupCoords;
          if (!coords?.latitude || !coords?.longitude) continue;
          const dist = haversineDistance(
            { latitude: lat, longitude: lng },
            { latitude: coords.latitude, longitude: coords.longitude }
          );
          if (dist <= radius) {
            results.push({ type: 'ride', id: doc.id, distanceKm: Math.round(dist * 100) / 100, data });
          }
        }
      })());
    }

    if (types.includes('food')) {
      fetchPromises.push((async () => {
        const snap = await db.collection('food_orders')
          .where('status', 'in', ['ready', 'preparing'])
          .orderBy('createdAt', 'desc')
          .limit(50)
          .get();
        for (const doc of snap.docs) {
          const data = doc.data();
          const coords = data.restaurantCoords || data.pickupCoords;
          if (!coords?.latitude || !coords?.longitude) continue;
          const dist = haversineDistance(
            { latitude: lat, longitude: lng },
            { latitude: coords.latitude, longitude: coords.longitude }
          );
          if (dist <= radius) {
            results.push({ type: 'food', id: doc.id, distanceKm: Math.round(dist * 100) / 100, data });
          }
        }
      })());
    }

    if (types.includes('parcel')) {
      fetchPromises.push((async () => {
        const snap = await db.collection('parcels')
          .where('status', '==', 'requested')
          .orderBy('createdAt', 'desc')
          .limit(50)
          .get();
        for (const doc of snap.docs) {
          const data = doc.data();
          const coords = data.pickupCoords;
          if (!coords?.lat || !coords?.lng) continue;
          const dist = haversineDistance(
            { latitude: lat, longitude: lng },
            { latitude: coords.lat, longitude: coords.lng }
          );
          if (dist <= radius) {
            results.push({ type: 'parcel', id: doc.id, distanceKm: Math.round(dist * 100) / 100, data });
          }
        }
      })());
    }

    if (types.includes('service')) {
      fetchPromises.push((async () => {
        const snap = await db.collection('service_requests')
          .where('status', '==', 'pending')
          .orderBy('createdAt', 'desc')
          .limit(50)
          .get();
        for (const doc of snap.docs) {
          const data = doc.data();
          const coords = data.location?.coords || data.coords;
          if (!coords?.latitude || !coords?.longitude) continue;
          const dist = haversineDistance(
            { latitude: lat, longitude: lng },
            { latitude: coords.latitude, longitude: coords.longitude }
          );
          if (dist <= radius) {
            results.push({ type: 'service', id: doc.id, distanceKm: Math.round(dist * 100) / 100, data });
          }
        }
      })());
    }

    await Promise.all(fetchPromises);

    results.sort((a, b) => a.distanceKm - b.distanceKm);

    return NextResponse.json(
      { ok: true, count: results.length, radiusKm: radius, lat, lng, jobs: results },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error: any) {
    console.error('[Jobs/Nearby]', error.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
