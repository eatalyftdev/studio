'use server';
/**
 * Payment helpers:
 * - chargeWallet: debit a user's wallet in a transaction-safe fashion.
 * - meSombWebhookHandler: example express handler to verify and process MeSomb webhook (server).
 *
 * NOTE: Adapt MeSomb verification to their actual webhook signature algorithm.
 */

import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export async function chargeWallet({
  userId,
  amount, // integer in cents
  metadata = {},
}: {
  userId: string;
  amount: number;
  metadata?: Record<string, any>;
}) {
  const db = getDb();
  const userRef = db.collection('users').doc(userId);
  return db.runTransaction(async (tx: any) => {
    const uSnap = await tx.get(userRef);
    if (!uSnap.exists()) throw new Error('User not found');
    const data = uSnap.data();
    const balance = (data?.wallet?.balance || 0);
    if (balance < amount) throw new Error('Insufficient balance');

    tx.update(userRef, { 'wallet.balance': balance - amount });

    const txRef = db.collection('transactions').doc();
    tx.set(txRef, {
      id: txRef.id,
      userId,
      amount,
      method: 'wallet',
      metadata,
      createdAt: Timestamp.now(),
    });

    return { success: true, transactionId: txRef.id };
  });
}

/**
 * Example MeSomb webhook handler (Express style).
 * Replace verification logic with the provider's requirements.
 */
export async function meSombWebhookHandler(req: any, res: any) {
  try {
    // Example: receive JSON body with { paymentId, trackingId, status, amount }
    const body = req.body;
    // TODO: verify signature from headers per MeSomb docs

    const { trackingId, status, amount } = body;
    if (!trackingId) {
      res.status(400).send('missing trackingId');
      return;
    }
    const db = getDb();
    // find ride/parcel with trackingId
    const rides = await db.collection('rides').where('trackingId', '==', trackingId).get();
    if (!rides.empty) {
      const rideDoc = rides.docs[0];
      if (status === 'success') {
        await db.collection('rides').doc(rideDoc.id).update({ paymentStatus: 'paid', paidAt: Timestamp.now(), paymentMethod: 'momo' });
      } else {
        await db.collection('rides').doc(rideDoc.id).update({ paymentStatus: 'failed' });
      }
      res.status(200).send('ok');
      return;
    }

    const parcels = await db.collection('parcels').where('trackingId', '==', trackingId).get();
    if (!parcels.empty) {
      const pDoc = parcels.docs[0];
      if (status === 'success') {
        await db.collection('parcels').doc(pDoc.id).update({ paymentStatus: 'paid', paidAt: Timestamp.now(), paymentMethod: 'momo' });
      } else {
        await db.collection('parcels').doc(pDoc.id).update({ paymentStatus: 'failed' });
      }
      res.status(200).send('ok');
      return;
    }

    res.status(404).send('not found');
  } catch (err) {
    console.error('MeSomb webhook handler error', err);
    res.status(500).send('error');
  }
}
