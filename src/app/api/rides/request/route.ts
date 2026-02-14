
import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth, getMessaging } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { haversineDistance } from '@/lib/utils';

/**
 * @fileOverview REST API: Ride Request Authority.
 * Authenticates user, performs geospatial pilot ranking, and initializes mission.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();
  const messaging = getMessaging();
  
  try {
    const token = request.headers.get('Authorization')?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decodedToken = await auth.verifyIdToken(token);
    const userId = decodedToken.uid;

    const payload = await request.json();
    const { pickupAddress, dropoffAddress, pickupCoords, dropoffCoords, serviceClass, paymentMethod } = payload;

    // 1. Matching Intelligence: Query online and available pilots
    const driversSnap = await db.collection('drivers')
      .where('isOnline', '==', true)
      .where('availability', '==', 'available')
      .get();

    if (driversSnap.empty) {
      return NextResponse.json({ error: 'NO_PILOTS_AVAILABLE', message: 'No available pilots in the sector.' }, { status: 404 });
    }

    // 2. Rank Pilots by Proximity and Rating
    const rankedPilots = driversSnap.docs
      .map(doc => {
        const data = doc.data();
        const dist = haversineDistance(
          { latitude: pickupCoords.latitude, longitude: pickupCoords.longitude },
          { latitude: data.location?.latitude || 0, longitude: data.location?.longitude || 0 }
        );
        return { id: doc.id, data, dist };
      })
      .sort((a, b) => {
        if (a.dist !== b.dist) return a.dist - b.dist;
        return (b.data.rating || 0) - (a.data.rating || 0);
      });

    const bestPilot = rankedPilots[0];

    // 3. Initialize Mission Manifest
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
      status: 'searching',
      driverId: null,
      paymentStatus: 'pending',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    await rideRef.set(rideData);

    // 4. Create Driver Request Node
    const requestRef = db.collection('driver_requests').doc();
    await requestRef.set({
        id: requestRef.id,
        rideId: rideRef.id,
        driverId: bestPilot.id,
        status: 'pending',
        expiresAt: Timestamp.fromMillis(Date.now() + 30000), // 30s TTL
        createdAt: Timestamp.now(),
    });

    // 5. Dispatch Push Alert to Pilot
    if (bestPilot.data.fcmToken) {
        const message = {
            token: bestPilot.data.fcmToken,
            notification: {
                title: "New Mission Alert! 🚕",
                body: `Ride requested to ${dropoffAddress.split(',')[0]}.`,
            },
            data: {
                type: 'new_ride_request',
                rideId: rideRef.id,
                requestId: requestRef.id
            },
            android: { priority: 'high' as const },
            apns: { payload: { aps: { 'content-available': 1 } } }
        };
        await messaging.send(message).catch(err => console.error("FCM dispatch failed:", err));
    }

    return NextResponse.json({ success: true, rideId: rideRef.id });

  } catch (error: any) {
    console.error('[Authority] Ride Request Failure:', error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
