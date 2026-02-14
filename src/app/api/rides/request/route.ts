import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * @fileOverview REST API: Ride Request Authority.
 * Authenticates user, finds best driver, and initializes mission manifest.
 */

export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();
  
  try {
    const token = request.headers.get('Authorization')?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // 1. Verify Identity
    const decodedToken = await auth.verifyIdToken(token);
    const userId = decodedToken.uid;

    const payload = await request.json();
    const { pickupAddress, dropoffAddress, pickupCoords, dropoffCoords, serviceClass, paymentMethod } = payload;

    // 2. Matching Intelligence: Find online and available pilots
    const driversSnap = await db.collection('drivers')
      .where('isOnline', '==', true)
      .where('availability', '==', 'available')
      .limit(10)
      .get();

    if (driversSnap.empty) {
      return NextResponse.json({ error: 'NO_PILOTS_AVAILABLE', message: 'No available pilots in the sector.' }, { status: 404 });
    }

    // Rank by Proximity (Simplistic sort for MVP)
    const bestDriver = driversSnap.docs.sort((a, b) => {
        const locA = a.data().location || { latitude: 0, longitude: 0 };
        const locB = b.data().location || { latitude: 0, longitude: 0 };
        const distA = Math.sqrt(Math.pow(pickupCoords.latitude - locA.latitude, 2) + Math.pow(pickupCoords.longitude - locA.longitude, 2));
        const distB = Math.sqrt(Math.pow(pickupCoords.latitude - locB.latitude, 2) + Math.pow(pickupCoords.longitude - locB.longitude, 2));
        return distA - distB;
    })[0];

    // 3. Create Mission Manifest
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
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    await rideRef.set(rideData);

    // 4. Create Driver Request Node
    const requestRef = db.collection('driver_requests').doc();
    await requestRef.set({
        id: requestRef.id,
        rideId: rideRef.id,
        driverId: bestDriver.id,
        status: 'pending',
        expiresAt: Timestamp.fromMillis(Date.now() + 30000), // 30s TTL
        createdAt: Timestamp.now(),
    });

    return NextResponse.json({ success: true, rideId: rideRef.id });

  } catch (error: any) {
    console.error('[API] Ride Request Failure:', error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
