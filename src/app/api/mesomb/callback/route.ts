import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb, getRtdb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // MeSomb sends 'id' as the internal transaction ref and 'status'
    const reference = body.reference || body.nonce; 
    const success = body.status === 'SUCCESS';
    const amount = Number(body.amount);

    const db = getDb();
    const rtdb = getRtdb();

    // 1. Identify the Payment Request
    // Extract ID from nonce (EATA_paymentRequestId)
    const paymentRequestId = reference.startsWith('EATA_') ? reference.replace('EATA_', '') : null;
    
    let paymentRef;
    let paymentData;

    if (paymentRequestId) {
        paymentRef = db.collection('payment_requests').doc(paymentRequestId);
        const pSnap = await paymentRef.get();
        if (pSnap.exists) paymentData = pSnap.data();
    }

    // Fallback: Query by reference if nonce logic differs
    if (!paymentData) {
        const query = await db.collection('payment_requests').where('reference', '==', body.reference).limit(1).get();
        if (!query.empty) {
            paymentRef = query.docs[0].ref;
            paymentData = query.docs[0].data();
        }
    }

    if (!paymentRef || !paymentData) {
        console.error(`Webhook: Orphaned transaction received. Ref: ${reference}`);
        return NextResponse.json({ ok: true }); // Acknowledge to gateway
    }

    if (paymentData.status === 'SUCCESS') {
        return NextResponse.json({ ok: true }); // Idempotency
    }

    if (!success) {
        await paymentRef.update({ status: 'FAILED', failureReason: body.message });
        return NextResponse.json({ ok: true });
    }

    // 2. ATOMIC SETTLEMENT TRANSACTION
    await db.runTransaction(async (tx) => {
        const walletRef = db.collection('wallets').doc(paymentData.userId);
        const userRef = db.collection('users').doc(paymentData.userId);
        const transactionRef = db.collection('transactions').doc();

        // Credit Wallet
        tx.set(walletRef, { 
            balance: FieldValue.increment(amount),
            updatedAt: FieldValue.serverTimestamp() 
        }, { merge: true });

        tx.set(userRef, { 'wallet.balance': FieldValue.increment(amount) }, { merge: true });

        // Update Request Node
        tx.update(paymentRef, {
            status: "SUCCESS",
            completedAt: FieldValue.serverTimestamp(),
        });

        // Record Permanent Ledger
        tx.set(transactionRef, {
            id: transactionRef.id,
            userId: paymentData.userId,
            amount: amount,
            type: 'credit',
            status: 'completed',
            details: paymentData.details || 'Wallet Top-Up',
            serviceType: 'Payment',
            method: 'momo',
            transactionDate: FieldValue.serverTimestamp(),
            reference: reference
        });

        // Handle Activation if mission metadata exists
        if (paymentData.missionMetadata) {
            const { type, id, metadata } = paymentData.missionMetadata;
            if (type === 'Ride') {
                tx.update(db.collection('rides').doc(id), { status: 'searching', paymentStatus: 'paid' });
            } else if (type === 'Parcel') {
                tx.update(db.collection('parcels').doc(id), { status: 'requested', paymentStatus: 'paid' });
            }
        }
    });

    // 3. User Notification
    const userSnap = await db.collection('users').doc(paymentData.userId).get();
    const fcmToken = userSnap.data()?.fcmToken;
    if (fcmToken) {
        await sendNotification({
            fcmToken,
            title: 'Top-Up Confirmed! ✅',
            body: `Your wallet has been credited with ₣${amount.toLocaleString()}.`,
            data: { type: 'payment_success' }
        }).catch(console.error);
    }

    return NextResponse.json({ ok: true });

  } catch (error: any) {
    console.error("Webhook Internal Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
