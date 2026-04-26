import { NextRequest, NextResponse } from 'next/server';
import { getDb, getMessaging } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { haversineDistance } from '@/lib/utils';
import { RIDE_API_URL, proxyToService } from '@/lib/api-config';
import { sendToMultipleTokens, extractTokens } from '@/ai/notifications';
import { withAuth } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';
import { generatePublicId } from '@/lib/public-id';

const WS_URL = process.env.WEBSOCKET_URL || 'http://localhost:3001';
const WS_SECRET = process.env.WEBSOCKET_SECRET ?? '';

async function broadcastJobToNearby(
  event: string,
  data: any,
  lat: number,
  lng: number,
  radiusKm: number,
  roles = ['driver']
) {
  try {
    await fetch(`${WS_URL}/internal/emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ws-secret': WS_SECRET },
      body: JSON.stringify({ event, data, targetLat: lat, targetLng: lng, radiusKm, roles }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Non-critical — WebSocket notify failure does not fail the request
  }
}

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export const POST = withAuth(async (request, decoded) => {
  const userId = decoded.uid;
  const authHeader = request.headers.get('Authorization');

  let payload;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON format." }, { status: 400 });
  }

  // 1. Try Railway rides microservice first
  const upstream = await proxyToService(
    `${RIDE_API_URL}/api/rides/request`,
    'POST',
    authHeader,
    payload
  );

  if (upstream) {
    if (upstream.ok) {
      const data = await upstream.json();
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  // 2. Fallback: internal Firebase Admin SDK logic
  const db = getDb();
  const messaging = getMessaging();

  if (!db) {
    return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'Service temporarily unavailable.' }, { status: 503 });
  }

  try {
    const {
      pickupAddress, dropoffAddress, pickupCoords, dropoffCoords,
      serviceClass, paymentMethod, fare,
      distanceKm, etaMinutes,
      // Live route metadata captured at booking time. Stored on the ride doc
      // so /ride/[rideId] can render the planned route without re-routing.
      routeDistanceMeters, routeDurationSeconds, routePolyline,
      promoId, promoCode, discount,
    } = payload;

    const driversSnap = await db.collection('drivers')
      .where('isOnline', '==', true)
      .where('availability', '==', 'available')
      .get();

    if (driversSnap.empty) {
      return NextResponse.json({
        error: 'NO_PILOTS_AVAILABLE',
        message: 'No verified pilots are currently active on the grid. Visit /admin/settings/system/seed to initialize pilot nodes for testing.'
      }, { status: 404 });
    }

    const rankedPilots = driversSnap.docs
      .map(doc => {
        const data = doc.data();
        const dist = haversineDistance(
          { latitude: pickupCoords.latitude, longitude: pickupCoords.longitude },
          { latitude: data.location?.latitude || 0, longitude: data.location?.longitude || 0 }
        );
        return { id: doc.id, data, dist };
      })
      .sort((a, b) => (a.dist !== b.dist ? a.dist - b.dist : (b.data.rating || 0) - (a.data.rating || 0)));

    const bestPilot = rankedPilots[0];

    const rideRef = db.collection('rides').doc();
    const publicId = await generatePublicId('ride');
    const rideData: Record<string, any> = {
      id: rideRef.id,
      publicId,
      userId,
      pickupAddress,
      dropoffAddress,
      pickupCoords,
      dropoffCoords,
      serviceClass,
      paymentMethod,
      fare: fare || 0,
      status: 'searching',
      driverId: null,
      paymentStatus: 'pending',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    // Persist optional live-route metadata so the customer tracking page can
    // render the planned route without paying for another Directions API call.
    if (typeof routeDistanceMeters  === 'number') rideData.routeDistanceMeters  = routeDistanceMeters;
    if (typeof routeDurationSeconds === 'number') rideData.routeDurationSeconds = routeDurationSeconds;
    if (typeof routePolyline        === 'string') rideData.routePolyline        = routePolyline;
    if (typeof distanceKm           === 'number') rideData.distanceKm           = distanceKm;
    if (typeof etaMinutes           === 'number') rideData.etaMinutes           = etaMinutes;
    if (typeof promoId              === 'string') rideData.promoId              = promoId;
    if (typeof promoCode            === 'string') rideData.promoCode            = promoCode;
    if (typeof discount             === 'number') rideData.discount             = discount;

    await rideRef.set(rideData);

    const requestRef = db.collection('driver_requests').doc();
    await requestRef.set({
      id: requestRef.id,
      rideId: rideRef.id,
      driverId: bestPilot.id,
      status: 'pending',
      expiresAt: Timestamp.fromMillis(Date.now() + 30000),
      createdAt: Timestamp.now(),
    });

    const tokens = extractTokens(bestPilot.data);
    if (tokens.length > 0) {
      sendToMultipleTokens({
        tokens,
        title: "New Mission Alert! 🚕",
        body: `Ride requested to ${dropoffAddress.split(',')[0]}.`,
        data: { type: 'new_ride_request', rideId: rideRef.id, requestId: requestRef.id },
      }).catch(() => { /* FCM failure is non-critical */ });
    }

    // Read proximity radius from settings (default 20km for drivers)
    let driverRadiusKm = 20;
    try {
      const proximitySnap = await db.collection('system/settings/proximity').doc('config').get();
      driverRadiusKm = proximitySnap.data()?.driverRadiusKm || 20;
    } catch { /* use default */ }

    // Broadcast ride request to all online drivers within radius via WebSocket
    await broadcastJobToNearby(
      'ride_request',
      { ...rideData, requestId: requestRef.id },
      pickupCoords.latitude,
      pickupCoords.longitude,
      driverRadiusKm,
      ['driver']
    );

    return NextResponse.json({ success: true, rideId: rideRef.id });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
});
