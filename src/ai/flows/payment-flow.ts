
'use server';
/**
 * Payment helpers:
 * - processPayment: securely initiates a MeSomb payment request.
 *
 * NOTE: This is a server-side flow.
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
  
  // In a real application, you would make an API call to MeSomb here.
  // For now, we will simulate the creation of the transaction and the event.
  
  const transactionRef = db.collection('transactions').doc();
  const mesombEventRef = db.collection('mesomb_events').doc(transactionRef.id); // Use tx ID as a unique ref
  
  const batch = db.batch();

  // Create the initial transaction record
  batch.set(transactionRef, {
      id: transactionRef.id,
      userId: userId,
      amount: amount,
      type: 'TOPUP',
      status: 'pending',
      method: 'mesomb',
      service: service,
      transactionDate: Timestamp.now(),
      metadata: { payer }
  });

  // Create the unverified MeSomb event
  // In a real scenario, the 'serviceRef' would come from MeSomb's API response.
  batch.set(mesombEventRef, {
      id: mesombEventRef.id,
      serviceRef: `SIM_${transactionRef.id}`, // Simulated Service Ref
      amount: amount,
      uid: userId,
      status: 'unverified',
      rawPayload: { simulated: true },
      createdAt: Timestamp.now()
  });

  try {
    await batch.commit();
    return { success: true, transactionId: transactionRef.id };
  } catch (error: any) {
    console.error("Failed to initiate payment:", error);
    return { success: false, error: error.message };
  }
}

/**
 * Example MeSomb webhook handler (Express style).
 * This would be a separate API route.
 * Replace verification logic with the provider's requirements.
 */
export async function meSombWebhookHandler(req: any, res: any) {
  try {
    // TODO: verify signature from headers per MeSomb docs
    const body = req.body;
    const { trxID, status, amount, service } = body;
    
    if (!trxID) {
      res.status(400).send('missing trxID');
      return;
    }
    const db = getDb();

    // Instead of directly updating, we create an event for manual verification.
    const eventRef = db.collection('mesomb_events').doc(trxID);
    const eventSnap = await eventRef.get();

    if (!eventSnap.exists) {
         await eventRef.set({
            serviceRef: trxID,
            amount: amount,
            uid: 'unknown', // We need to resolve this
            status: 'unverified',
            rawPayload: body,
            createdAt: Timestamp.now()
        });
    }

    res.status(200).send('ok');
  } catch (err) {
    console.error('MeSomb webhook handler error', err);
    res.status(500).send('error');
  }
}

    