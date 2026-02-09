
'use server';
/**
 * MeSomb Production Payment Flow:
 * - processPayment: Initiates a real-time USSD push via MeSomb API.
 * - Captures mission-critical IDs (rideId, parcelId, orderId) for the webhook to finalize.
 */

import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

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
  };
}) {
  const db = getDb();
  
  // 1. Fetch MeSomb Credentials from System Config
  const settingsSnap = await db.collection('system/settings/payments').doc('mesomb').get();
  const config = settingsSnap.data();

  if (!config || !config.applicationKey || !config.accessKey) {
      console.error("MeSomb: Credentials missing in system configuration.");
      return { success: false, error: "Payment gateway not configured by administrator." };
  }

  // 2. Prepare predictable ID for tracking
  const transactionRef = db.collection('transactions').doc();
  const txId = transactionRef.id;
  const nonce = `EATA_${txId}`;

  // 3. Initiate MeSomb API Request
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

    // 4. Record Pending Transaction in Ledger
    await transactionRef.set({
        id: txId,
        userId: userId,
        amount: amount,
        type: 'credit',
        status: 'pending',
        method: 'mesomb',
        service: service,
        serviceType: serviceType,
        details: details || `${serviceType} via ${service} (${payer})`,
        transactionDate: Timestamp.now(),
        mesombRef: result.transaction?.pk || null,
        // Embed mission IDs for the webhook handler
        rideId: metadata.rideId || null,
        parcelId: metadata.parcelId || null,
        orderId: metadata.orderId || null,
        metadata: { payer, nonce }
    });

    return { success: true, transactionId: txId, message: "USSD Prompt sent to your phone." };

  } catch (error: any) {
    console.error("MeSomb Initiation Error:", error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Simulated Webhook Trigger (For Development Only)
 */
export async function simulateMeSombCallback(trxID: string, success: boolean = true) {
    const baseUrl = process.env.VERCEL_URL 
        ? `https://${process.env.VERCEL_URL}` 
        : 'http://localhost:9002';
        
    await fetch(`${baseUrl}/api/mesomb/callback`, {
        method: 'POST',
        body: JSON.stringify({
            status: success ? 'SUCCESS' : 'FAILED',
            amount: 5000,
            trxID: trxID
        }),
        headers: { 'Content-Type': 'application/json' }
    });

    return { success: true };
}
