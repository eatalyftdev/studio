import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import serviceAccount from '@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json';

// Ensure the route is dynamic
export const dynamic = 'force-dynamic';

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount as admin.ServiceAccount)
  });
}

const db = getFirestore();

/**
 * MeSomb Webhook Handler
 * Automatically credits wallet balances upon successful payment confirmation.
 */
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    console.log('Received MeSomb callback:', data);

    const { status, amount, trxID, service } = data;

    if (!trxID || !status) {
      return NextResponse.json({ success: false, message: 'Missing required fields.' }, { status: 400 });
    }

    // 1. Replay Attack Prevention: Use a system lock doc
    const lockRef = db.collection('system_locks').doc(`mesomb_${trxID}`);
    const lockSnap = await lockRef.get();
    if (lockSnap.exists) {
        console.warn(`Attempted duplicate processing for trxID: ${trxID}`);
        return new Response(null, { status: 200 }); // Acknowledge but skip
    }

    // 2. Locate the original transaction in the platform
    // We check collectionGroup to find the transaction regardless of path
    const transactionQuery = await db.collectionGroup('transactions').where('id', '==', trxID).limit(1).get();
    
    if (transactionQuery.empty) {
        console.error(`Transaction ${trxID} not found. Logging for manual triage.`);
        await db.collection('unmapped_payments').doc(trxID).set({
            ...data,
            receivedAt: FieldValue.serverTimestamp(),
            error: 'TRANSACTION_NOT_FOUND'
        });
        return new Response(null, { status: 200 });
    }

    const transactionDoc = transactionQuery.docs[0];
    const { userId } = transactionDoc.data();

    // 3. Atomic Update: Finalize Transaction & Credit Wallet
    await db.runTransaction(async (t) => {
        // Set the lock
        t.set(lockRef, { processedAt: FieldValue.serverTimestamp() });

        // Update transaction status
        t.update(transactionDoc.ref, { 
            status: status === 'SUCCESS' ? 'completed' : 'failed', 
            mesombStatus: status,
            confirmedAt: FieldValue.serverTimestamp()
        });

        if (status === 'SUCCESS') {
            const walletRef = db.collection('wallets').doc(userId);
            const walletDoc = await t.get(walletRef);

            if (walletDoc.exists) {
                t.update(walletRef, { 
                    balance: FieldValue.increment(amount),
                    updatedAt: FieldValue.serverTimestamp()
                });
            } else {
                // Initialize wallet if it doesn't exist (failsafe)
                t.set(walletRef, {
                    uid: userId,
                    balance: amount,
                    currency: 'XAF',
                    status: 'active',
                    updatedAt: FieldValue.serverTimestamp()
                });
            }

            // Update the audit event log
            const eventRef = db.collection('mesomb_events').doc(trxID);
            t.set(eventRef, {
                id: trxID,
                status: 'verified',
                autoProcessed: true,
                amount,
                uid: userId,
                processedAt: FieldValue.serverTimestamp()
            }, { merge: true });
        }
    });

    console.log(`Successfully auto-processed top-up for user ${userId}. Amount: ₣${amount}`);
    return new Response(null, { status: 200 });

  } catch (error: any) {
    console.error('Error processing MeSomb callback:', error);
    // Always acknowledge 200 to prevent MeSomb from retrying endlessly on internal logic errors
    return new Response(null, { status: 200 });
  }
}
