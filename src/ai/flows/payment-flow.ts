'use server';
/**
 * MeSomb Production Payment Flow & Wallet Settlement:
 * Optimized to proxy secure operations via API routes or Admin SDK directly.
 */

import { getDb, getRtdb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';

/**
 * Initiates a real-time USSD push via the secure /api/payments node.
 * This function acts as a server-side bridge for client components.
 */
export async function processPayment(payload: {
  userId: string;
  payer: string;
  amount: number;
  service: 'MTN' | 'ORANGE';
  serviceType?: string;
  details?: string;
  metadata?: any;
}) {
  try {
    const baseUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:9002';
    const response = await fetch(`${baseUrl}/api/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    return await response.json();
  } catch (error: any) {
    console.error("Payment Proxy Error:", error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Settle a mission using existing wallet balance.
 * Uses Admin SDK to bypass security rules and ensure atomicity.
 */
export async function settleMissionWithWallet({
    userId,
    amount,
    serviceType,
    missionId,
    metadata = {}
}: {
    userId: string;
    amount: number;
    serviceType: string;
    missionId: string;
    metadata?: any;
}) {
    const db = getDb();
    const rtdb = getRtdb();
    
    try {
        await db.runTransaction(async (t) => {
            const walletRef = db.collection('wallets').doc(userId);
            const userRef = db.collection('users').doc(userId);
            const walletSnap = await t.get(walletRef);

            if (!walletSnap.exists || (walletSnap.data()?.balance || 0) < amount) {
                throw new Error("Insufficient wallet balance.");
            }

            // 1. Deduct Balance & Reward Pts
            const pointsAccrued = Math.floor(amount * 0.1); // 10% accrual logic
            t.update(walletRef, { 
                balance: FieldValue.increment(-amount),
                points: FieldValue.increment(pointsAccrued),
                updatedAt: Timestamp.now() 
            });
            t.update(userRef, { 
                'wallet.balance': FieldValue.increment(-amount),
                'wallet.points': FieldValue.increment(pointsAccrued)
            });

            // 2. Record Transaction Ledger
            const txRef = db.collection('transactions').doc();
            t.set(txRef, {
                id: txRef.id,
                userId,
                amount,
                type: 'payment',
                status: 'completed',
                method: 'wallet',
                serviceType,
                details: `${serviceType} Settlement`,
                transactionDate: Timestamp.now(),
                missionId,
                promoId: metadata.promoId || null,
                discount: metadata.discount || 0,
                loyaltyEarned: pointsAccrued
            });

            // 3. Handle Promo Usage ATOMICALLY
            if (metadata.promoId) {
                const promoRef = db.collection('promo_codes').doc(metadata.promoId);
                t.update(promoRef, { usedCount: FieldValue.increment(1) });

                const usageRef = db.collection('promo_usage').doc(`${metadata.promoId}_${userId}`);
                t.set(usageRef, {
                    promoId: metadata.promoId,
                    userId,
                    usedCount: FieldValue.increment(1),
                    lastUsedAt: Timestamp.now()
                }, { merge: true });
            }

            // 4. Activate Mission Node
            if (serviceType === 'Ride') {
                const rideRef = db.collection('rides').doc(missionId);
                t.update(rideRef, { 
                    status: 'searching', 
                    paymentStatus: 'paid', 
                    paymentMethod: 'wallet',
                    publicToDrivers: true 
                });
                const rideSnap = await t.get(rideRef);
                await rtdb.ref(`pending_rides/${missionId}`).set({ ...rideSnap.data(), status: 'searching' });
            } else if (serviceType === 'Parcel') {
                const parcelRef = db.collection('parcels').doc(missionId);
                t.update(parcelRef, { 
                    status: 'requested', 
                    paymentStatus: 'paid', 
                    paymentMethod: 'wallet',
                    publicToAgents: true 
                });
                const parcelSnap = await t.get(parcelRef);
                await rtdb.ref(`pending_parcels/${missionId}`).set({ ...parcelSnap.data(), status: 'requested' });
            } else if (serviceType === 'Bus') {
                const bookingRef = db.collection('bus').doc(missionId);
                t.update(bookingRef, { status: 'confirmed' });
                
                if (metadata.tripId && metadata.seats) {
                    const tripRef = db.collection('trips').doc(metadata.tripId);
                    t.update(tripRef, {
                        occupancy: FieldValue.increment(metadata.seats.length),
                        bookedSeats: FieldValue.arrayUnion(...metadata.seats)
                    });
                }
            } else if (serviceType === 'Food') {
                const orderRef = db.collection('food_orders').doc(missionId);
                t.set(orderRef, {
                    id: missionId,
                    userId,
                    vendorId: metadata.vendorId,
                    totalAmount: amount,
                    status: 'pending',
                    orderDate: Timestamp.now(),
                    items: metadata.cart || [],
                    paymentMethod: 'wallet',
                    paymentStatus: 'paid'
                });
                await rtdb.ref(`pending_orders/${metadata.vendorId}/${missionId}`).set({
                    id: missionId,
                    totalAmount: amount,
                    status: 'pending',
                    orderDate: Date.now()
                });
            }
        });

        return { success: true };
    } catch (error: any) {
        console.error("Wallet Settlement Failure:", error.message);
        return { success: false, error: error.message };
    }
}
