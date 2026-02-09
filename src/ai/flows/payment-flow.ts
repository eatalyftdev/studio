'use server';
/**
 * MeSomb Production Payment Flow & Wallet Settlement:
 * Consolidated logic using Admin SDK directly to avoid permission and gateway errors.
 */

import { getDb, getRtdb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';

/**
 * Initiates a real-time USSD push via direct Admin SDK access.
 * This function handles credential retrieval and gateway communication on the server.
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
  const db = getDb();
  
  try {
    // 1. Fetch Credentials Privileged
    const settingsRef = db.doc('system/settings/payments/mesomb');
    const settingsSnap = await settingsRef.get();
    const config = settingsSnap.data();

    if (!config || !config.applicationKey || !config.accessKey) {
      throw new Error("Payment gateway configuration missing or uninitialized.");
    }

    const transactionRef = db.collection('transactions').doc();
    const txId = transactionRef.id;
    const nonce = `EATA_${txId}`;

    // 2. Direct Gateway Handshake
    const response = await fetch('https://mesomb.com/api/v1.1/payment/collect/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-MeSomb-Application': config.applicationKey,
            'X-MeSomb-Merchant': config.accessKey,
            'Authorization': `Token ${config.secretKey}` 
        },
        body: JSON.stringify({
            amount: payload.amount,
            service: payload.service,
            payer: payload.payer,
            country: 'CM',
            currency: 'XAF',
            nonce: nonce,
            reference: `EataPay_${txId.substring(0, 5)}`
        })
    });

    const result = await response.json();

    if (response.status !== 200) {
        throw new Error(result.detail || result.message || "Gateway rejected the request.");
    }

    // 3. Record Intent in Ledger
    await transactionRef.set({
        id: txId,
        userId: payload.userId,
        amount: payload.amount,
        type: 'payment',
        status: 'pending',
        method: 'momo',
        service: payload.service,
        serviceType: payload.serviceType || 'Wallet Settlement',
        details: payload.details || `${payload.serviceType} via ${payload.service}`,
        transactionDate: Timestamp.now(),
        // Mission Metadata for Webhook Activator
        rideId: payload.metadata?.rideId || null,
        parcelId: payload.metadata?.parcelId || null,
        orderId: payload.metadata?.orderId || null,
        tripId: payload.metadata?.tripId || null,
        seats: payload.metadata?.seats || null,
        promoId: payload.metadata?.promoId || null,
        discount: payload.metadata?.discount || 0,
        metadata: { payer: payload.payer, nonce }
    });

    return { success: true, transactionId: txId };

  } catch (error: any) {
    console.error("Payment Protocol Failure:", error.message);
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
            const pointsAccrued = Math.floor(amount * 0.1); 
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
