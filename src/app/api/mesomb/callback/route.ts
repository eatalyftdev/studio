import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

/**
 * @fileOverview Secure MeSomb Webhook Callback Handler.
 * This route processes incoming payment confirmations from MeSomb.
 * It credits the user wallet AND updates the specific transaction record.
 */

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    
    // MeSomb Payload normalization
    const status = data.status || (data.success ? 'SUCCESS' : 'FAILED');
    const amount = Number(data.amount);
    const trxID = data.trxID || data.id;

    if (!trxID) {
        console.warn("MeSomb Webhook: Received payload without transaction ID.");
        return NextResponse.json({ success: false, message: "Invalid payload" });
    }

    const db = getDb();
    
    // 1. Locate the platform transaction (Global search)
    const transactionRef = db.collection('transactions').doc(trxID);
    const transactionDoc = await transactionRef.get();

    if (!transactionDoc.exists) {
        console.error(`MeSomb Webhook: No matching platform record found for ID ${trxID}`);
        // Log the orphan event for admin investigation
        await db.collection('orphan_payments').doc(trxID).set({
            payload: data,
            receivedAt: FieldValue.serverTimestamp()
        });
        return NextResponse.json({ success: true, message: "Orphan logged" });
    }

    const { userId } = transactionDoc.data()!;

    // 2. Atomic Wallet Update & Transaction Finalization
    await db.runTransaction(async (t) => {
        // Mark the transaction as completed/failed in the global registry
        t.update(transactionRef, { 
            status: status === 'SUCCESS' ? 'completed' : 'failed', 
            updatedAt: FieldValue.serverTimestamp(),
            rawGatewayResponse: data
        });

        if (status === 'SUCCESS') {
            const walletRef = db.collection('wallets').doc(userId);
            const userRef = db.collection('users').doc(userId);

            // Increment the balance
            t.set(walletRef, { 
                balance: FieldValue.increment(amount),
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });

            t.set(userRef, {
                'wallet.balance': FieldValue.increment(amount),
                'wallet.lastCreditAt': FieldValue.serverTimestamp()
            }, { merge: true });

            // 3. Update the transaction copy in the user's subcollection if it exists
            const userTxRef = db.collection('users').doc(userId).collection('transactions').doc(trxID);
            t.set(userTxRef, { 
                status: 'completed',
                updatedAt: FieldValue.serverTimestamp()
            }, { merge: true });
        }
    });

    // 4. Dispatch Push Notification if successful
    if (status === 'SUCCESS') {
        const userDoc = await db.collection('users').doc(userId).get();
        const userData = userDoc.data();
        if (userData?.fcmToken) {
            sendNotification({
                fcmToken: userData.fcmToken,
                title: 'Payment Successful! ₣' + amount.toLocaleString(),
                body: 'Your mission settlement has been authorized successfully.',
                data: { type: 'wallet_update' }
            }).catch(err => console.error("FCM: Webhook notification failed", err));
        }
    }

    return NextResponse.json({ success: true, status: 'PROCESSED' });

  } catch (error: any) {
    console.error("MeSomb Webhook Protocol Exception:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
