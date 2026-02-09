
'use server';
/**
 * MeSomb Production Payment Flow & Wallet Settlement:
 * - processPayment: Initiates a real-time USSD push via MeSomb API.
 * - settleMissionWithWallet: Deducts wallet balance and activates mission using Admin SDK.
 */

import { getDb, getRtdb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';

export async function processPayment({
  userId,
  payer,
  amount,
  service,
  serviceType = 'Wallet Top-Up',
  details,
  metadata = {},
}: {
  userId: string;
  payer: string;
  amount: number;
  service: 'MTN' | 'ORANGE';
  serviceType?: string;
  details?: string;
  metadata?: {
      rideId?: string;
      parcelId?: string;
      orderId?: string;
      tripId?: string;
      seats?: string[];
  };
}) {
  const db = getDb();
  
  // 1. Fetch MeSomb Credentials
  const settingsSnap = await db.collection('system/settings/payments').doc('mesomb').get();
  const config = settingsSnap.data();

  if (!config || !config.applicationKey || !config.accessKey) {
      return { success: false, error: "Payment gateway not configured." };
  }

  const transactionRef = db.collection('transactions').doc();
  const txId = transactionRef.id;
  const nonce = `EATA_${txId}`;

  try {
    const response = await fetch('https://mesomb.com/api/v1.1/payment/collect/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-MeSomb-Application': config.applicationKey,
            'X-MeSomb-Merchant': config.accessKey,
            'Authorization': `Token ${config.secretKey}` 
        },
        body: JSON.stringify({
            amount: amount,
            service: service,
            payer: payer,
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

    // Record Pending Transaction
    await transactionRef.set({
        id: txId,
        userId: userId,
        amount: amount,
        type: 'payment',
        status: 'pending',
        method: 'momo',
        service: service,
        serviceType: serviceType,
        details: details || `${serviceType} via ${service}`,
        transactionDate: Timestamp.now(),
        // Embed mission IDs for the webhook
        rideId: metadata.rideId || null,
        parcelId: metadata.parcelId || null,
        orderId: metadata.orderId || null,
        tripId: metadata.tripId || null,
        seats: metadata.seats || null,
        metadata: { payer, nonce }
    });

    return { success: true, transactionId: txId };

  } catch (error: any) {
    console.error("MeSomb Error:", error.message);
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

            if (!walletSnap.exists || walletSnap.data()?.balance < amount) {
                throw new Error("Insufficient wallet balance.");
            }

            // 1. Deduct Balance
            t.update(walletRef, { 
                balance: FieldValue.increment(-amount),
                updatedAt: Timestamp.now() 
            });
            t.update(userRef, { 'wallet.balance': FieldValue.increment(-amount) });

            // 2. Record Transaction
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
                missionId
            });

            // 3. Activate Mission Node
            if (serviceType === 'Ride') {
                const rideRef = db.collection('rides').doc(missionId);
                t.update(rideRef, { status: 'searching', paymentStatus: 'paid', publicToDrivers: true });
                // Broadcast to RTDB
                const rideData = (await rideRef.get()).data();
                await rtdb.ref(`pending_rides/${missionId}`).set({ ...rideData, status: 'searching' });
            } else if (serviceType === 'Parcel') {
                const parcelRef = db.collection('parcels').doc(missionId);
                t.update(parcelRef, { status: 'requested', paymentStatus: 'paid', publicToAgents: true });
                // Broadcast to RTDB
                const parcelData = (await parcelRef.get()).data();
                await rtdb.ref(`pending_parcels/${missionId}`).set({ ...parcelData, status: 'requested' });
            } else if (serviceType === 'Bus') {
                // Bus bookings are already in 'booked' status but need confirming
                const bookingRef = db.collection('bus').doc(missionId);
                t.update(bookingRef, { status: 'confirmed' });
            } else if (serviceType === 'Food') {
                const orderRef = db.collection('food_orders').doc(missionId);
                t.update(orderRef, { status: 'pending' });
            }
        });

        return { success: true };
    } catch (error: any) {
        console.error("Wallet Settlement Failure:", error.message);
        return { success: false, error: error.message };
    }
}
