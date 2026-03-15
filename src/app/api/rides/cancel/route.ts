import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * Cancel a ride and release the driver back to available status.
 * Can be called by the driver when a ride is already cancelled by the customer.
 */
export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  const token = authHeader?.split('Bearer ')[1];
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getDb();
  const auth = getAuth();
  if (!db || !auth) return NextResponse.json({ error: 'SYSTEM_OFFLINE' }, { status: 503 });

  try {
    const decoded = await auth.verifyIdToken(token);
    const callerId = decoded.uid;
    const { rideId } = await request.json();
    if (!rideId) return NextResponse.json({ error: 'rideId required' }, { status: 400 });

    await db.runTransaction(async (tx) => {
      const rideRef = db.collection('rides').doc(rideId);
      const rideSnap = await tx.get(rideRef);
      if (!rideSnap.exists) throw new Error('Ride not found');
      const ride = rideSnap.data()!;

      const isCaller = ride.userId === callerId || ride.driverId === callerId;
      if (!isCaller) throw new Error('Not authorized to cancel this ride');

      const alreadyDone = ride.status === 'completed';
      if (alreadyDone) throw new Error('Ride already completed');

      tx.update(rideRef, {
        status: 'cancelled',
        cancelledAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      if (ride.driverId) {
        const driverRef = db.collection('drivers').doc(ride.driverId);
        tx.update(driverRef, {
          availability: 'available',
          currentJobId: null,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      const requestsSnap = await db
        .collection('driver_requests')
        .where('rideId', '==', rideId)
        .where('status', '==', 'pending')
        .get();
      requestsSnap.forEach((d) => tx.update(d.ref, { status: 'expired', updatedAt: FieldValue.serverTimestamp() }));
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
