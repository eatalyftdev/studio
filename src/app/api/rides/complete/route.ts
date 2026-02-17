import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { calculateRideFare } from '@/lib/fare';

/**
 * @fileOverview REST API: Ride Finalization & Financial Settlement.
 * Privileged settlement node powered by Admin SDK.
 * Implements Transparency Protocol: Records full fare to global and pilot ledgers.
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

    const { rideId, distanceMeters, durationMinutes } = await request.json();

    const result = await db.runTransaction(async (tx) => {
        const rideRef = db.collection('rides').doc(rideId);
        const rideSnap = await tx.get(rideRef);

        if (!rideSnap.exists) throw new Error("Mission manifest not found.");
        const ride = rideSnap.data()!;
        
        if (ride.driverId !== driverId) throw new Error("Authorization Violation: Manifest pilot mismatch.");

        // 1. Calculate Fare Intelligence
        const totalFare = calculateRideFare({ 
            distanceMeters: distanceMeters || 0, 
            durationMinutes: durationMinutes || 0 
        });
        
        // 2. ATOMIC CUSTOMER SETTLEMENT (If not paid)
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

            // Deduct from customer
            tx.update(customerWalletRef, { 
                balance: FieldValue.increment(-totalFare), 
                updatedAt: FieldValue.serverTimestamp() 
            });
            tx.update(db.collection('users').doc(ride.userId), { 
                'wallet.balance': FieldValue.increment(-totalFare) 
            });
            tx.update(rideRef, { paymentStatus: 'paid' });
        }

        const commission = Math.round(totalFare * 0.2); // 20% Platform Fee
        const pilotEarnings = totalFare - commission;

        // 3. Credit Pilot Wallet (Net)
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

        // 4. Record Ledger Entries (TRANSPARENCY PROTOCOL)
        // Global Admin Ledger
        const globalTxRef = db.collection('transactions').doc();
        const txData = {
            id: globalTxRef.id,
            userId: ride.userId,
            driverId: driverId,
            amount: totalFare,
            yield: pilotEarnings,
            type: 'debit',
            status: 'completed',
            serviceType: 'Mobility',
            details: `Mobility Mission: ${ride.id.substring(0,6)}`,
            transactionDate: FieldValue.serverTimestamp()
        };
        tx.set(globalTxRef, txData);

        // Pilot Personal Ledger
        const pilotTxRef = db.collection('users').doc(driverId).collection('transactions').doc(globalTxRef.id);
        tx.set(pilotTxRef, {
            ...txData,
            type: 'credit',
            details: `Ride Yield: ${ride.id.substring(0,6)}`,
            amount: pilotEarnings, // Wallet credit
            missionValue: totalFare // Transparency
        });

        // 5. Finalize Manifest
        tx.update(rideRef, {
            status: 'completed',
            fare: totalFare,
            commission,
            pilotEarnings,
            completedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
            paymentStatus: 'paid'
        });

        return { success: true, fare: totalFare };
    });

    if (result.error === 'PAYMENT_REQUIRED') {
        return NextResponse.json(result, { status: 402 });
    }

    return NextResponse.json(result);

  } catch (error: any) {
    console.error("[Authority] Settlement Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
