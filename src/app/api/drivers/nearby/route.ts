import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { haversineDistance } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const WS_URL = process.env.WEBSOCKET_URL || 'http://localhost:3001';
const WS_SECRET = process.env.WEBSOCKET_SECRET ?? '';
const DEFAULT_RADIUS_KM = 30;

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
    const decoded = await auth.verifyIdToken(token);
    const callerSnap = await db.collection('users').doc(decoded.uid).get();
    const callerRole = callerSnap.data()?.role || 'user';

    // Only admins and dispatchers can query nearby drivers
    if (!['admin', 'dispatch'].includes(callerRole)) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const url = new URL(request.url);
    const lat = parseFloat(url.searchParams.get('lat') || '');
    const lng = parseFloat(url.searchParams.get('lng') || '');
    const radius = parseFloat(url.searchParams.get('radius') || String(DEFAULT_RADIUS_KM));
    const roles = (url.searchParams.get('roles') || 'driver,agent').split(',');

    if (!isFinite(lat) || !isFinite(lng)) {
      return NextResponse.json({ error: 'INVALID_COORDS' }, { status: 400 });
    }

    // 1. Try WebSocket engine real-time registry first (most accurate)
    try {
      const wsResp = await fetch(
        `${WS_URL}/internal/nearby-drivers?lat=${lat}&lng=${lng}&radius=${radius}&roles=${roles.join(',')}`,
        {
          headers: { 'x-ws-secret': WS_SECRET },
          signal: AbortSignal.timeout(2000),
        }
      );
      if (wsResp.ok) {
        const wsData = await wsResp.json();
        return NextResponse.json(
          { ok: true, source: 'realtime', ...wsData },
          { headers: { 'Cache-Control': 'no-store' } },
        );
      }
    } catch {
      console.warn('[Drivers/Nearby] WS registry unavailable, falling back to Firestore');
    }

    // 2. Fallback: Firestore driver_locations collection (slightly stale — within 10s)
    const now = Date.now();
    const STALE_THRESHOLD_MS = 60000; // 60 seconds

    const snap = await db.collection('driver_locations')
      .where('isOnline', '==', true)
      .get();

    const nearby: any[] = [];

    for (const doc of snap.docs) {
      const data = doc.data();
      if (!roles.includes(data.role)) continue;

      // Skip stale records
      const lastUpdated = data.lastUpdatedAt?.toMillis?.() || 0;
      if (now - lastUpdated > STALE_THRESHOLD_MS) continue;

      if (!data.latitude || !data.longitude) continue;

      const dist = haversineDistance(
        { latitude: lat, longitude: lng },
        { latitude: data.latitude, longitude: data.longitude }
      );

      if (dist <= radius) {
        nearby.push({
          userId: doc.id,
          role: data.role,
          lat: data.latitude,
          lng: data.longitude,
          distanceKm: Math.round(dist * 100) / 100,
          lastSeen: lastUpdated,
        });
      }
    }

    nearby.sort((a, b) => a.distanceKm - b.distanceKm);

    return NextResponse.json(
      { ok: true, source: 'firestore', count: nearby.length, nearby },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error: any) {
    console.error('[Drivers/Nearby]', error.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
