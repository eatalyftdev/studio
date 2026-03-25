import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth, getMessaging } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { haversineDistance } from '@/lib/utils';
import { RIDE_API_URL, proxyToService } from '@/lib/api-config';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  const token = authHeader?.split('Bearer ')[1];

  if (!token) {
    return NextResponse.json({ error: 'UNAUTHORIZED', message: 'Missing authentication node.' }, { status: 401 });
  }

  const payload = await request.json();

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
      console.log('[Rides/Request] Handled by Railway microservice');
      return NextResponse.json(data);
    }
    if (upstream.status < 500) {
      const data = await upstream.json().catch(() => ({}));
      console.warn(`[Rides/Request] Railway rejected: ${upstream.status}`);
      return NextResponse.json(data, { status: upstream.status });
    }
  }

  // 2. Fallback: internal Firebase Admin SDK logic
  console.log('[Rides/Request] Railway unavailable — using Firebase fallback');
  const db = getDb();
  const auth = getAuth();
  const messaging = getMessaging();

  if (!db || !auth) {
    return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'The authority hub is currently inaccessible.' }, { status: 503 });
  }

  try {
    const decodedToken = await auth.verifyIdToken(token);
    const userId = decodedToken.uid;
    const { pickupAddress, dropoffAddress, pickupCoords, dropoffCoords, serviceClass, paymentMethod, fare } = payload;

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
    const rideData = {
      id: rideRef.id,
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

    const fcmToken = bestPilot.data.fcmToken;
    if (messaging && fcmToken) {
      messaging.send({
        token: fcmToken as string,
        notification: { title: "New Mission Alert! 🚕", body: `Ride requested to ${dropoffAddress.split(',')[0]}.` },
        data: { type: 'new_ride_request', rideId: rideRef.id, requestId: requestRef.id },
        android: { priority: 'high' as const },
        apns: { payload: { aps: { 'content-available': 1 } } }
      }).catch(e => console.warn('[FCM] Dispatch failed:', e.message));
    }

    return NextResponse.json({ success: true, rideId: rideRef.id });

  } catch (error: any) {
    console.error('[Rides/Request] Fatal failure:', error.message);
    return NextResponse.json({ error: 'INTERNAL_CORE_FAILURE', message: error.message }, { status: 500 });
  }
}
