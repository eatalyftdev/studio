'use server';
/**
 * MeSomb Production Payment Flow & Refund Protocol:
 * Restricted to privileged operations using Admin SDK.
 * All DB operations here bypass client rules.
 */

import { getDb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';

/**
 * Initiates a real-time USSD push via direct Admin SDK access.
 * Transactions are written to both root and user subcollections for ledger visibility.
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
    const settingsRef = db.doc('system/settings/payments/mesomb');
    const settingsSnap = await settingsRef.get();
    const config = settingsSnap.data();

    if (!config || !config.applicationKey || !config.accessKey) {
      throw new Error("GATEWAY_NODE_OFFLINE: Payment configuration missing.");
    }

    const transactionRef = db.collection('transactions').doc();
    const subTxRef = db.collection('users').doc(payload.userId).collection('transactions').doc(transactionRef.id);
    const txId = transactionRef.id;
    const nonce = `EATA_${txId}`;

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

    const transactionData = {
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
        rideId: payload.metadata?.rideId || null,
        parcelId: payload.metadata?.parcelId || null,
        orderId: payload.metadata?.orderId || null,
        tripId: payload.metadata?.tripId || null,
        seats: payload.metadata?.seats || null,
        promoId: payload.metadata?.promoId || null,
        discount: payload.metadata?.discount || 0,
        metadata: { payer: payload.payer, nonce }
    };

    // Atomic sync to both ledger nodes
    const batch = db.batch();
    batch.set(transactionRef, transactionData);
    batch.set(subTxRef, transactionData);
    await batch.commit();

    return { success: true, transactionId: txId };

  } catch (error: any) {
    console.error("Payment Protocol Failure:", error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Executes a terminal cancellation and atomically refunds the user's wallet.
 * Powered by privileged Admin SDK to ensure financial integrity.
 */
export async function cancelMissionAndRefund({
  missionId,
  missionType,
  reason = 'Administrative/User Cancellation'
}: {
  missionId: string;
  missionType: 'Ride' | 'Parcel' | 'Food';
  reason?: string;
}) {
  const db = getDb();
  const collectionName = missionType === 'Ride' ? 'rides' : (missionType === 'Parcel' ? 'parcels' : 'food_orders');
  const missionRef = db.collection(collectionName).doc(missionId);

  try {
    return await db.runTransaction(async (tx) => {
      const missionSnap = await tx.get(missionRef);
      if (!missionSnap.exists) throw new Error("Mission node not found in cluster.");
      
      const missionData = missionSnap.data()!;
      if (missionData.status === 'cancelled') return { success: true, message: "Mission already terminated." };

      // 1. Update Mission State
      tx.update(missionRef, { 
        status: 'cancelled', 
        cancelledAt: Timestamp.now(),
        cancellationReason: reason
      });

      // 2. Settle Refund if paid
      if (missionData.paymentStatus === 'paid') {
        const amount = Number(missionData.fare || missionData.price || missionData.totalAmount || 0);
        const userId = missionData.userId;

        if (amount > 0 && userId) {
          const walletRef = db.collection('wallets').doc(userId);
          const userRef = db.collection('users').doc(userId);
          const transactionRef = db.collection('transactions').doc();
          const subTxRef = db.collection('users').doc(userId).collection('transactions').doc(transactionRef.id);

          tx.set(walletRef, { 
            balance: FieldValue.increment(amount),
            updatedAt: Timestamp.now() 
          }, { merge: true });

          tx.set(userRef, { 
            'wallet.balance': FieldValue.increment(amount) 
          }, { merge: true });

          const refundTx = {
            id: transactionRef.id,
            userId,
            amount,
            type: 'credit',
            status: 'completed',
            details: `Refunded: ${missionType}`,
            serviceType: 'Refund',
            transactionDate: Timestamp.now(),
            metadata: { missionId, reason }
          };

          tx.set(transactionRef, refundTx);
          tx.set(subTxRef, refundTx);
        }
      }

      return { success: true };
    });
  } catch (error: any) {
    console.error("Cancellation Protocol Failure:", error.message);
    return { success: false, error: error.message };
  }
}
