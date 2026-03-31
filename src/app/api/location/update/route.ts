import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const WS_URL = process.env.WEBSOCKET_URL || 'http://localhost:3001';
const WS_SECRET = process.env.WEBSOCKET_SECRET ?? '';

/** Notify WebSocket server of location update */
async function notifyWsServer(userId: string, role: string, lat: number, lng: number) {
  try {
    await fetch(`${WS_URL}/internal/emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ws-secret': WS_SECRET },
      body: JSON.stringify({
        event: 'location:broadcast',
        room: 'admin',
        data: { userId, role, lat, lng, timestamp: Date.now() },
      }),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    // Non-critical — WebSocket notify failure does not fail the request
  }
}

export async function POST(request: NextRequest) {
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
    const userId = decoded.uid;

    const body = await request.json();
    const { latitude, longitude, lat, lng, isOnline = true } = body;

    const finalLat = latitude ?? lat;
    const finalLng = longitude ?? lng;

    // Validate coordinate ranges (basic spoofing protection)
    if (
      typeof finalLat !== 'number' || typeof finalLng !== 'number' ||
      finalLat < -90 || finalLat > 90 || finalLng < -180 || finalLng > 180 ||
      !isFinite(finalLat) || !isFinite(finalLng)
    ) {
      return NextResponse.json({ error: 'INVALID_COORDS', message: 'lat must be −90..90, lng must be −180..180' }, { status: 400 });
    }

    // Get user role from Firestore
    const userSnap = await db.collection('users').doc(userId).get();
    const role = userSnap.data()?.role || 'user';

    // Upsert location record
    await db.collection('driver_locations').doc(userId).set({
      userId,
      role,
      latitude: finalLat,
      longitude: finalLng,
      isOnline,
      lastUpdatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    // Also update the user's main record location field (for backward compat with existing haversine queries)
    await db.collection(role === 'driver' ? 'drivers' : role === 'agent' ? 'agents' : 'users')
      .doc(userId)
      .set({
        location: { latitude: finalLat, longitude: finalLng },
        lastSeen: FieldValue.serverTimestamp(),
      }, { merge: true })
      .catch(() => {}); // Non-critical

    // Notify WebSocket engine
    await notifyWsServer(userId, role, finalLat, finalLng);

    return NextResponse.json({ ok: true, userId, latitude: finalLat, longitude: finalLng });
  } catch (error: any) {
    console.error('[Location/Update]', error.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
