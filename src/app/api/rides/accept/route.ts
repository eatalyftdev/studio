import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * @fileOverview REST API: Ride Acceptance Protocol.
 * Hardened transaction to link pilot to mission manifest.
 */

export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();
  
  try {
    const token = request.headers.get('Authorization')?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decodedToken = await auth.verifyIdToken(token);
    const driverId = decodedToken.uid;

    const { rideId } = await request.json();

    const result = await db.runTransaction(async (tx) => {
        const rideRef = db.collection('rides').doc(rideId);
        const driverRef = db.collection('drivers').doc(driverId);

        const rideSnap = await tx.get(rideRef);
        const driverSnap = await tx.get(driverRef);

        if (!rideSnap.exists) throw new Error("Mission node expired.");
        const ride = rideSnap.data()!;
        if (ride.status !== 'searching' || ride.driverId) throw new Error("Mission already claimed.");

        if (!driverSnap.exists || driverSnap.data()?.availability !== 'available') {
            throw new Error("Pilot node busy or inactive.");
        }

        // Atomic Linkage
        tx.update(rideRef, {
            status: 'matched',
            driverId: driverId,
            assignedAt: Timestamp.now(),
            updatedAt: Timestamp.now()
        });

        tx.update(driverRef, {
            availability: 'busy',
            currentJobId: rideId,
            updatedAt: Timestamp.now()
        });

        return { success: true };
    });

    return NextResponse.json(result);

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
