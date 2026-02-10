import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Universal Settlement Webhook.
 * Handles financial finality across Vercel and Firestore.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // MeSomb Payload Extraction
    const reference = body.reference || body.nonce; 
    const success = body.status === 'SUCCESS';
    const amount = Number(body.amount);

    // 1. Resolve Payment Request Node
    const paymentRequestId = reference.startsWith('EATA_') ? reference.replace('EATA_', '') : null;
    let paymentRef;
    let paymentData;

    if (paymentRequestId) {
        paymentRef = adminDb.collection('payment_requests').doc(paymentRequestId);
        const pSnap = await paymentRef.get();
        if (pSnap.exists) paymentData = pSnap.data();
    }

    if (!paymentData) {
        const query = await adminDb.collection('payment_requests').where('reference', '==', body.reference).limit(1).get();
        if (!query.empty) {
            paymentRef = query.docs[0].ref;
            paymentData = query.docs[0].data();
        }
    }

    if (!paymentRef || !paymentData) {
        console.warn(`Webhook: Orphaned transaction reference: ${reference}`);
        return NextResponse.json({ ok: true }); 
    }

    // IDEMPOTENCY: Prevent double wallet credit
    if (paymentData.status === 'SUCCESS') {
        return NextResponse.json({ ok: true });
    }

    if (!success) {
        await paymentRef.update({ status: 'FAILED', failureReason: body.message });
        return NextResponse.json({ ok: true });
    }

    // 2. ATOMIC SETTLEMENT TRANSACTION (Bypasses all client rules)
    await adminDb.runTransaction(async (tx) => {
        const walletRef = adminDb.collection('wallets').doc(paymentData.userId);
        const userRef = adminDb.collection('users').doc(paymentData.userId);
        const transactionRef = adminDb.collection('transactions').doc();

        // Update Wallet & User Summary
        tx.set(walletRef, { 
            balance: FieldValue.increment(amount),
            updatedAt: FieldValue.serverTimestamp() 
        }, { merge: true });

        tx.set(userRef, { 'wallet.balance': FieldValue.increment(amount) }, { merge: true });

        // Record Permanent Ledger Entry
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

        // Handle Automatic Mission Activation
        if (paymentData.missionMetadata) {
            const { type, id } = paymentData.missionMetadata;
            const missionRef = adminDb.collection(type === 'Ride' ? 'rides' : (type === 'Parcel' ? 'parcels' : 'food_orders')).doc(id);
            tx.update(missionRef, { 
                status: type === 'Ride' ? 'searching' : (type === 'Parcel' ? 'requested' : 'pending'),
                paymentStatus: 'paid' 
            });
        }

        // Finalize Request State
        tx.update(paymentRef, {
            status: "SUCCESS",
            completedAt: FieldValue.serverTimestamp(),
        });
    });

    // 3. Dispatch Push Confirmation
    const userSnap = await adminDb.collection('users').doc(paymentData.userId).get();
    const fcmToken = userSnap.data()?.fcmToken;
    if (fcmToken) {
        await sendNotification({
            fcmToken,
            title: 'Settlement Confirmed! ✅',
            body: `Your EataPay wallet has been credited with ₣${amount.toLocaleString()}.`,
            data: { type: 'payment_success' }
        }).catch(console.error);
    }

    return NextResponse.json({ ok: true });

  } catch (error: any) {
    console.error("Vercel Webhook Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
