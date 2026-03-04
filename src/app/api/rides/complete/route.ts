import { NextRequest, NextResponse } from 'next/server';
import { getDb, getAuth } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { calculateRideFare } from '@/lib/fare';

/**
 * @fileOverview REST API: Ride Finalization & Financial Settlement.
 * Privileged settlement node powered by Admin SDK.
 * Implements the 65/35 Influencer split and 80/20 Pilot split.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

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
        const discountAmount = Number(ride.discount || ride.discountAmount || 0);
        
        // 1. ATOMIC CUSTOMER SETTLEMENT (If not paid)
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

        // 2. PILOT YIELD (80/20 Split)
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

        // 3. INFLUENCER REWARD PROTOCOL (65% Influencer / 35% Admin of applied discount)
        if (ride.promoId && discountAmount > 0) {
            const promoSnap = await tx.get(db.collection('promo_codes').doc(ride.promoId));
            const promoData = promoSnap.data();

            if (promoData?.creatorId && promoData.creatorId !== 'none') {
                const influencerId = promoData.creatorId;
                const adminCommission = Math.round(discountAmount * 0.35); // 35% Platform
                const influencerYield = discountAmount - adminCommission; // 65% Influencer

                const influencerRef = db.collection('influencers').doc(influencerId);
                const influencerWalletRef = db.collection('wallets').doc(influencerId);
                const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

                tx.set(influencerRef, {
                    revenue: FieldValue.increment(influencerYield),
                    balance: FieldValue.increment(influencerYield),
                    lastActivity: FieldValue.serverTimestamp()
                }, { merge: true });
                tx.set(influencerWalletRef, { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                tx.set(adminWalletRef, { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                
                // Record Reward Split in Ledger
                const rewardTxRef = db.collection('transactions').doc();
                tx.set(rewardTxRef, {
                    id: rewardTxRef.id,
                    type: 'promo_reward_split',
                    influencerId,
                    discountAmount,
                    influencerYield,
                    adminCommission,
                    promoId: ride.promoId,
                    transactionDate: FieldValue.serverTimestamp(),
                    status: 'completed'
                });
            }
        }

        // 4. RECORD LEDGER ENTRIES
        const globalTxRef = db.collection('transactions').doc();
        const txData = {
            id: globalTxRef.id,
            userId: ride.userId,
            driverId: driverId,
            amount: totalFare,
            type: 'payment',
            status: 'completed',
            serviceType: 'Ride',
            method: ride.paymentMethod || 'wallet',
            details: `Ride Fulfillment: ${ride.id.substring(0,6)}`,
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

    if (result.error === 'PAYMENT_REQUIRED') return NextResponse.json(result, { status: 402 });
    return NextResponse.json(result);

  } catch (error: any) {
    console.error("[Authority] Settlement Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
