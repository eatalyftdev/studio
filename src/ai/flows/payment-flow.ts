'use server';
/**
 * MeSomb Production Payment Flow & Refund Protocol:
 * Restricted to privileged operations using Admin SDK.
 * All DB operations here bypass client rules.
 */

import { getDb } from '@/ai/firebase';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';

/**
 * Atomic Wallet Payment Node.
 * Deducts funds from user wallet and activates mission server-side.
 * Bypasses client rules to ensure financial integrity.
 */
export async function processWalletPayment({
  userId,
  amount,
  serviceType,
  missionMetadata
}: {
  userId: string;
  amount: number;
  serviceType: string;
  missionMetadata: { type: string; id: string };
}) {
  const db = getDb();
  
  try {
    return await db.runTransaction(async (tx) => {
      const walletRef = db.collection('wallets').doc(userId);
      const userRef = db.collection('users').doc(userId);
      const transactionRef = db.collection('transactions').doc();
      const subTxRef = db.collection('users').doc(userId).collection('transactions').doc(transactionRef.id);

      const walletSnap = await tx.get(walletRef);
      const balance = walletSnap.exists ? (walletSnap.data()?.balance || 0) : 0;

      if (balance < amount) {
        throw new Error("INSUFFICIENT_FUNDS: Wallet node has insufficient credits.");
      }

      const pointsEarned = Math.floor(amount * 0.1);

      // 1. Deduct Balance & Increment Points
      tx.update(walletRef, { 
        balance: FieldValue.increment(-amount),
        points: FieldValue.increment(pointsEarned),
        updatedAt: Timestamp.now() 
      });

      tx.update(userRef, {
        'wallet.balance': FieldValue.increment(-amount),
        'wallet.points': FieldValue.increment(pointsEarned)
      });

      // 2. Record Ledger Entry
      const txData = {
        id: transactionRef.id,
        userId,
        amount,
        type: 'payment',
        status: 'completed',
        method: 'wallet',
        serviceType,
        details: `${serviceType} Settlement`,
        transactionDate: Timestamp.now(),
        missionId: missionMetadata.id,
        loyaltyEarned: pointsEarned
      };

      tx.set(transactionRef, txData);
      tx.set(subTxRef, txData);

      // 3. Activate Mission Node
      const { type, id } = missionMetadata;
      const collectionName = type === 'Ride' ? 'rides' : (type === 'Parcel' ? 'parcels' : 'food_orders');
      const missionRef = db.collection(collectionName).doc(id);

      tx.update(missionRef, { 
        status: type === 'Ride' ? 'searching' : (type === 'Parcel' ? 'requested' : 'pending'),
        paymentStatus: 'paid',
        updatedAt: Timestamp.now()
      });

      return { success: true };
    });
  } catch (error: any) {
    console.error("Wallet Payment Protocol Failure:", error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Initiates a real-time USSD push via direct Admin SDK access.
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
    const txId = transactionRef.id;
    const nonce = `EATA_${txId}`;
    const sanitizedPhone = payload.payer.replace(/\D/g, '').slice(-9);

    // API Engine Subdomain (Bypasses WordPress Site)
    const endpoint = 'https://api.mesomb.com/api/v1.1/payment/collect/';

    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-MeSomb-Application': config.applicationKey,
            'X-MeSomb-Merchant': config.accessKey,
            'Authorization': `Token ${config.secretKey}` 
        },
        body: JSON.stringify({
            amount: payload.amount,
            service: payload.service,
            payer: sanitizedPhone,
            country: 'CM',
            currency: 'XAF',
            nonce: nonce,
            reference: `EataPay_${txId.substring(0, 5)}`
        })
    });

    const responseText = await response.text();
    let result;
    try {
        result = JSON.parse(responseText);
    } catch (e) {
        throw new Error(`Gateway returned non-JSON response. Check subdomain routing.`);
    }

    if (!response.ok) {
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
        metadata: { payer: sanitizedPhone, nonce }
    };

    await transactionRef.set(transactionData);

    return { success: true, transactionId: txId };

  } catch (error: any) {
    console.error("Payment Protocol Failure:", error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Executes a terminal cancellation and atomically refunds the user's wallet.
 * This is restricted to Admin SDK to ensure financial integrity.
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

          // Atomic Credit via Admin SDK (Bypasses rules)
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
            method: 'admin_reversal',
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
