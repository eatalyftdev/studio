'use server';
/**
 * Payment helpers:
 * - processPayment: Initiates a transaction record.
 * 
 * NOTE: In production, this would call the MeSomb API.
 * The automatic balance update happens via the webhook handler in /api/mesomb/callback.
 */

import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export async function processPayment({
  userId,
  payer,
  amount,
  service,
}: {
  userId: string;
  payer: string;
  amount: number;
  service: 'MTN' | 'ORANGE';
}) {
  const db = getDb();
  
  // Create a predictable ID for the MeSomb transaction to link with the callback
  const transactionRef = db.collection('transactions').doc();
  const txId = transactionRef.id;
  
  const batch = db.batch();

  // 1. Create the pending transaction record
  batch.set(transactionRef, {
      id: txId,
      userId: userId,
      amount: amount,
      type: 'credit', // Credit to the user's wallet
      status: 'pending',
      method: 'mesomb',
      service: service,
      serviceType: 'Wallet Top-Up',
      details: `Wallet top-up via ${service} (${payer})`,
      transactionDate: Timestamp.now(),
      metadata: { payer }
  });

  // 2. Log the event for the Admin Dashboard audit trail
  const mesombEventRef = db.collection('mesomb_events').doc(txId);
  batch.set(mesombEventRef, {
      id: txId,
      serviceRef: `SIM_${txId}`, // In real life, this comes from the gateway
      amount: amount,
      uid: userId,
      status: 'unverified',
      rawPayload: { simulated: true, initiator: payer },
      createdAt: Timestamp.now()
  });

  try {
    await batch.commit();
    // Return the transactionId so the client can optionally poll or wait
    return { success: true, transactionId: txId };
  } catch (error: any) {
    console.error("Failed to initiate payment:", error);
    return { success: false, error: error.message };
  }
}

/**
 * Simulated Webhook Trigger (For Development Only)
 * Allows testing the automatic wallet crediting logic.
 */
export async function simulateMeSombCallback(trxID: string, success: boolean = true) {
    const db = getDb();
    const txSnap = await db.collection('transactions').doc(trxID).get();
    
    if (!txSnap.exists) throw new Error('Transaction not found');
    const txData = txSnap.data();

    // Trigger the same logic as the real webhook route
    // Note: In production, this would be an external POST request to /api/mesomb/callback
    const payload = {
        status: success ? 'SUCCESS' : 'FAILED',
        amount: txData?.amount,
        trxID: trxID,
        service: txData?.service
    };

    // We can simulate the fetch call
    const baseUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:9002';
    await fetch(`${baseUrl}/api/mesomb/callback`, {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' }
    });

    return { success: true };
}
