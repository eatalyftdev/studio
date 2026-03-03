import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { calculateRideFare } from '@/lib/fare';

/**
 * @fileOverview REST API: Ride Finalization & Financial Settlement.
 * Privileged settlement node powered by Admin SDK.
 * Integrated with Mailgun Invoice Dispatch.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  const auth = getAuth();
  
  if (!db || !auth) {
      return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'The authority hub is currently inaccessible.' }, { status: 503 });
  }

  try {
    const token = request.headers.get('Authorization')?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decodedToken = await auth.verifyIdToken(token);
    const driverId = decodedToken.uid;

    const { rideId, distanceMeters, durationMinutes } = await request.json();

    const result = await db.runTransaction(async (tx) => {
        const rideRef = db.collection('rides').doc(rideId);
        const rideSnap = await tx.get(rideRef);

        if (!rideSnap.exists) throw new Error("Mission manifest not found.");
        const ride = rideSnap.data()!;
        
        if (ride.driverId !== driverId) throw new Error("Authorization Violation: Manifest pilot mismatch.");

        const totalFare = calculateRideFare({ 
            distanceMeters: distanceMeters || 0, 
            durationMinutes: durationMinutes || 0 
        });
        
        if (ride.paymentStatus !== 'paid' && ride.paymentMethod === 'wallet') {
            const customerWalletRef = db.collection('wallets').doc(ride.userId);
            const customerWalletSnap = await tx.get(customerWalletRef);
            const balance = customerWalletSnap.data()?.balance || 0;

            if (balance < totalFare) {
                return { 
                    success: false, 
                    error: 'PAYMENT_REQUIRED', 
                    message: 'Insufficient user wallet balance.', 
                    outstanding: totalFare 
                };
            }

            tx.update(customerWalletRef, { 
                balance: FieldValue.increment(-totalFare), 
                updatedAt: FieldValue.serverTimestamp() 
            });
            tx.update(db.collection('users').doc(ride.userId), { 
                'wallet.balance': FieldValue.increment(-totalFare) 
            });
            tx.update(rideRef, { paymentStatus: 'paid' });
        }

        const commission = Math.round(totalFare * 0.2);
        const pilotEarnings = totalFare - commission;

        const pilotWalletRef = db.collection('wallets').doc(driverId);
        const pilotRef = db.collection('drivers').doc(driverId);

        tx.set(pilotWalletRef, { 
            balance: FieldValue.increment(pilotEarnings), 
            updatedAt: FieldValue.serverTimestamp() 
        }, { merge: true });
        
        tx.update(pilotRef, {
            availability: 'available',
            currentJobId: null,
            totalTrips: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp()
        });

        const globalTxRef = db.collection('transactions').doc();
        const txData = {
            id: globalTxRef.id,
            userId: ride.userId,
            driverId: driverId,
            amount: totalFare,
            yield: pilotEarnings,
            type: 'debit',
            status: 'completed',
            serviceType: 'Ride',
            details: `Mobility Mission: ${ride.id.substring(0,6)}`,
            transactionDate: FieldValue.serverTimestamp()
        };
        tx.set(globalTxRef, txData);

        tx.update(rideRef, {
            status: 'completed',
            fare: totalFare,
            commission,
            pilotEarnings,
            completedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
            paymentStatus: 'paid'
        });

        return { success: true, fare: totalFare, userId: ride.userId };
    });

    if (result.success && !result.error) {
        // Asynchronous Invoice Dispatch
        const userDoc = await db.collection('users').doc(result.userId).get();
        const userEmail = userDoc.data()?.email;
        if (userEmail) {
            const baseUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000';
            fetch(`${baseUrl}/api/email/invoice`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ missionId: rideId, missionType: 'Ride', email: userEmail })
            }).catch(console.error);
        }
    }

    if (result.error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });
    return NextResponse.json(result);

  } catch (error: any) {
    console.error("[Authority] Settlement Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
