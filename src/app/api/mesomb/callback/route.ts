import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

/**
 * @fileOverview Secure MeSomb Webhook Callback Handler.
 * This route processes incoming payment confirmations from MeSomb.
 */

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    
    // MeSomb Payload structure can vary slightly depending on API version.
    // Usually: { status: 'SUCCESS'|'FAILED', amount: number, trxID: string, success: boolean }
    const status = data.status || (data.success ? 'SUCCESS' : 'FAILED');
    const amount = Number(data.amount);
    const trxID = data.trxID || data.id;

    if (!trxID) {
        console.warn("MeSomb Webhook: Received payload without transaction ID.");
        return NextResponse.json({ success: false, message: "Invalid payload" });
    }

    const db = getDb();
    
    // 1. Locate the platform transaction (searching by ID or nonce metadata)
    const transactionQuery = await db.collectionGroup('transactions').where('id', '==', trxID).limit(1).get();
    
    // Fallback: Check if we used the Firestore ID as the reference in MeSomb
    let transactionDoc = transactionQuery.empty ? null : transactionQuery.docs[0];
    
    if (!transactionDoc) {
        // Search by custom metadata if needed
        const metaQuery = await db.collectionGroup('transactions').where('mesombRef', '==', trxID).limit(1).get();
        if (!metaQuery.empty) transactionDoc = metaQuery.docs[0];
    }

    if (!transactionDoc) {
        console.error(`MeSomb Webhook: No matching platform record found for ID ${trxID}`);
        // Log the orphan event for admin investigation
        await db.collection('orphan_payments').doc(trxID).set({
            payload: data,
            receivedAt: FieldValue.serverTimestamp()
        });
        return NextResponse.json({ success: true, message: "Orphan logged" });
    }

    const { userId } = transactionDoc.data();

    // 2. Atomic Wallet Update & Transaction Finalization
    await db.runTransaction(async (t) => {
        const docRef = transactionDoc!.ref;
        
        // Mark as completed or failed
        t.update(docRef, { 
            status: status === 'SUCCESS' ? 'completed' : 'failed', 
            updatedAt: FieldValue.serverTimestamp(),
            rawGatewayResponse: data
        });

        if (status === 'SUCCESS') {
            const walletRef = db.collection('wallets').doc(userId);
            const userRef = db.collection('users').doc(userId);

            t.set(walletRef, { 
                balance: FieldValue.increment(amount),
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });

            t.set(userRef, {
                'wallet.balance': FieldValue.increment(amount),
                'wallet.lastCreditAt': FieldValue.serverTimestamp()
            }, { merge: true });

            // 3. Dispatch auditory/push notification
            const userDoc = await userRef.get();
            const userData = userDoc.data();
            if (userData?.fcmToken) {
                sendNotification({
                    fcmToken: userData.fcmToken,
                    title: 'Wallet Recharged! ₣' + amount.toLocaleString(),
                    body: 'Your EataPay balance has been updated successfully.',
                    data: { type: 'wallet_update' }
                }).catch(err => console.error("FCM: Webhook notification failed", err));
            }
        }
    });

    return NextResponse.json({ success: true, status: 'PROCESSED' });

  } catch (error: any) {
    console.error("MeSomb Webhook Protocol Exception:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
