
import { NextRequest } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

// Resilient callback handler using unified Admin SDK initialization
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { status, amount, trxID } = data;

    if (!trxID || !status) return new Response(null, { status: 200 });

    const db = getDb();
    const lockRef = db.collection('system_locks').doc(`mesomb_${trxID}`);
    const lockSnap = await lockRef.get();
    if (lockSnap.exists) return new Response(null, { status: 200 });

    const transactionQuery = await db.collectionGroup('transactions').where('id', '==', trxID).limit(1).get();
    
    if (transactionQuery.empty) return new Response(null, { status: 200 });

    const transactionDoc = transactionQuery.docs[0];
    const { userId } = transactionDoc.data();

    await db.runTransaction(async (t) => {
        t.set(lockRef, { processedAt: FieldValue.serverTimestamp() });
        t.update(transactionDoc.ref, { 
            status: status === 'SUCCESS' ? 'completed' : 'failed', 
            mesombStatus: status 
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

            // NOTIFY USER: Top-Up Confirmed
            const userDoc = await db.collection('users').doc(userId).get();
            const userData = userDoc.data();
            if (userData?.fcmToken) {
                // Background notification dispatch
                sendNotification({
                    fcmToken: userData.fcmToken,
                    title: 'Wallet Recharged! ₣' + amount.toLocaleString(),
                    body: 'Your EataPay balance has been updated successfully.',
                    data: { type: 'wallet_update' }
                }).catch(console.error);
            }
        }
    });

    return new Response(null, { status: 200 });
  } catch (error) {
    console.error("MeSomb Callback Protocol Error:", error);
    return new Response(null, { status: 200 });
  }
}
