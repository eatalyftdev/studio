
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

/**
 * @fileOverview Secure MeSomb Webhook Callback Handler.
 * This route processes incoming payment confirmations and credits user wallets.
 */

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { status, amount, trxID } = data;

    if (!trxID || !status) {
        console.warn("MeSomb: Invalid callback payload received.");
        return new Response("Invalid payload", { status: 200 }); // Always return 200 to acknowledge receipt
    }

    const db = getDb();
    
    // 1. Idempotency Lock: Prevent double-processing
    const lockRef = db.collection('system_locks').doc(`mesomb_${trxID}`);
    const lockSnap = await lockRef.get();
    if (lockSnap.exists) {
        console.log(`MeSomb: Transaction ${trxID} already processed. Skipping.`);
        return new Response("Already processed", { status: 200 });
    }

    // 2. Find associated platform transaction
    const transactionQuery = await db.collectionGroup('transactions').where('id', '==', trxID).limit(1).get();
    
    if (transactionQuery.empty) {
        console.error(`MeSomb: No transaction found for ID ${trxID}`);
        return new Response("Transaction not found", { status: 200 });
    }

    const transactionDoc = transactionQuery.docs[0];
    const { userId } = transactionDoc.data();

    // 3. Atomic State Transition
    await db.runTransaction(async (t) => {
        t.set(lockRef, { 
            processedAt: FieldValue.serverTimestamp(),
            status: status 
        });

        t.update(transactionDoc.ref, { 
            status: status === 'SUCCESS' ? 'completed' : 'failed', 
            mesombStatus: status,
            updatedAt: FieldValue.serverTimestamp()
        });

        if (status === 'SUCCESS') {
            const walletRef = db.collection('wallets').doc(userId);
            t.set(walletRef, { 
                balance: FieldValue.increment(amount),
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });

            t.set(db.collection('mesomb_events').doc(trxID), {
                status: 'verified',
                autoProcessed: true,
                processedAt: FieldValue.serverTimestamp()
            }, { merge: true });

            // 4. Background Push Notification Dispatch
            // Fetch user node for FCM token
            const userDoc = await db.collection('users').doc(userId).get();
            const userData = userDoc.data();
            if (userData?.fcmToken) {
                sendNotification({
                    fcmToken: userData.fcmToken,
                    title: 'Wallet Recharged! ₣' + amount.toLocaleString(),
                    body: 'Your EataPay balance has been updated successfully.',
                    data: { type: 'wallet_update' }
                }).catch(err => console.error("FCM: Notification dispatch failed", err));
            }
        }
    });

    return new Response("OK", { status: 200 });
  } catch (error) {
    console.error("MeSomb: Callback protocol exception:", error);
    return new Response("Internal Server Error", { status: 200 });
  }
}
