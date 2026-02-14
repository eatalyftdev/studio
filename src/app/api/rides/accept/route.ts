
import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * @fileOverview REST API: Ride Acceptance Protocol.
 * Transactional pilot assignment using Admin SDK.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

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
        
        if (ride.status !== 'searching' || ride.driverId) {
            throw new Error("Mission already claimed by another pilot.");
        }

        const driver = driverSnap.data();
        if (!driver || driver.availability !== 'available') {
            throw new Error("Pilot node is currently busy or offline.");
        }

        // Atomic Update: Link Pilot to Manifest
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

        // Close all other requests for this ride
        const otherReqs = await db.collection('driver_requests')
            .where('rideId', '==', rideId)
            .where('status', '==', 'pending')
            .get();
            
        otherReqs.forEach(doc => {
            tx.update(doc.ref, { status: 'expired' });
        });

        return { success: true };
    });

    return NextResponse.json(result);

  } catch (error: any) {
    console.error("[Authority] Acceptance Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
