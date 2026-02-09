'use server';
/**
 * MeSomb Production Payment Flow:
 * Restricted to Mobile Money Gateway handshake only.
 * Other settlements (Wallet) use Client SDK + Rules.
 */

import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * Initiates a real-time USSD push via direct Admin SDK access.
 * This is the ONLY privileged payment action.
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
    // Fetch Credentials from Privileged Config Node
    const settingsRef = db.doc('system/settings/payments/mesomb');
    const settingsSnap = await settingsRef.get();
    const config = settingsSnap.data();

    if (!config || !config.applicationKey || !config.accessKey) {
      throw new Error("GATEWAY_NODE_OFFLINE: Payment configuration missing.");
    }

    const transactionRef = db.collection('transactions').doc();
    const txId = transactionRef.id;
    const nonce = `EATA_${txId}`;

    // Handshake with MeSomb Gateway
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

    // Record Intent in Ledger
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
