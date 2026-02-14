import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { calculateRideFare } from '@/lib/fare';

/**
 * @fileOverview REST API: Ride Finalization & Financial Settlement.
 * Executes wallet deductions and earnings credits via Admin SDK.
 */

export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();
  
  try {
    const token = request.headers.get('Authorization')?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decodedToken = await auth.verifyIdToken(token);
    const driverId = decodedToken.uid;

    const { rideId, distanceMeters, durationMinutes } = await request.json();

    const result = await db.runTransaction(async (tx) => {
        const rideRef = db.collection('rides').doc(rideId);
        const rideSnap = await tx.get(rideRef);

        if (!rideSnap.exists) throw new Error("Mission not found.");
        const ride = rideSnap.data()!;
        if (ride.driverId !== driverId) throw new Error("Manifest mismatch: Unauthorized pilot.");

        // 1. Calculate Fare Intelligence
        const fare = calculateRideFare({ distanceMeters, durationMinutes });
        const commission = Math.round(fare * 0.2); // 20% Platform Fee
        const driverEarnings = fare - commission;

        // 2. Ledger Updates
        const userWalletRef = db.collection('wallets').doc(ride.userId);
        const driverWalletRef = db.collection('wallets').doc(driverId);
        const driverRef = db.collection('drivers').doc(driverId);

        // Deduct from User (If Wallet)
        if (ride.paymentMethod === 'wallet') {
            const walletSnap = await tx.get(userWalletRef);
            if ((walletSnap.data()?.balance || 0) < fare) throw new Error("Insufficient user liquidity.");
            tx.update(userWalletRef, { balance: FieldValue.increment(-fare), updatedAt: Timestamp.now() });
        }

        // Credit to Pilot
        tx.set(driverWalletRef, { balance: FieldValue.increment(driverEarnings), updatedAt: Timestamp.now() }, { merge: true });
        
        tx.update(driverRef, {
            availability: 'available',
            currentJobId: null,
            totalTrips: FieldValue.increment(1),
            updatedAt: Timestamp.now()
        });

        // 3. Finalize Mission Node
        tx.update(rideRef, {
            status: 'completed',
            fare,
            commission,
            driverEarnings,
            completedAt: Timestamp.now(),
            updatedAt: Timestamp.now()
        });

        return { success: true, fare };
    });

    return NextResponse.json(result);

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
