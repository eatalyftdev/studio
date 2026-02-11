import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Universal Settlement Webhook (Admin SDK Powered).
 * Orchestrates financial finality and mission activation server-side.
 * Implements idempotency and atomic transactions to prevent double-crediting.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    console.log("[Webhook] MeSomb Callback Received:", body);
    
    const reference = body.reference || body.nonce; 
    const success = body.status === 'SUCCESS';
    const amount = Number(body.amount);

    // 1. Resolve Payment Request Node
    let paymentRequestId = null;
    if (reference && reference.startsWith('EATA_')) {
        paymentRequestId = reference.replace('EATA_', '');
    }

    let paymentRef = null;
    let paymentData = null;

    if (paymentRequestId) {
        paymentRef = adminDb.collection('payment_requests').doc(paymentRequestId);
        const pSnap = await paymentRef.get();
        if (pSnap.exists) {
            paymentData = pSnap.data();
        }
    }

    // Fallback: Search by reference index
    if (!paymentData && reference) {
        const query = await adminDb.collection('payment_requests').where('reference', '==', reference).limit(1).get();
        if (!query.empty) {
            paymentRef = query.docs[0].ref;
            paymentData = query.docs[0].data();
        }
    }

    if (!paymentRef || !paymentData) {
        console.warn(`[Webhook] Orphaned reference ignored: ${reference}`);
        return NextResponse.json({ ok: true }); 
    }

    // IDEMPOTENCY: Prevent double settlement
    if (paymentData.status === 'SUCCESS') {
        return NextResponse.json({ ok: true });
    }

    if (!success) {
        await paymentRef.update({ status: 'FAILED', failureReason: body.message || 'Gateway rejected' });
        return NextResponse.json({ ok: true });
    }

    // 2. ATOMIC SETTLEMENT TRANSACTION (Bypassing Client Rules)
    await adminDb.runTransaction(async (tx) => {
        const walletRef = adminDb.collection('wallets').doc(paymentData.userId);
        const userRef = adminDb.collection('users').doc(paymentData.userId);
        const transactionRef = adminDb.collection('transactions').doc();
        const subTxRef = adminDb.collection('users').doc(paymentData.userId).collection('transactions').doc(transactionRef.id);

        const pointsEarned = Math.floor(amount * 0.1);

        // Update Wallet & User Summary Atomically
        tx.set(walletRef, { 
            balance: FieldValue.increment(amount),
            points: FieldValue.increment(pointsEarned),
            updatedAt: FieldValue.serverTimestamp() 
        }, { merge: true });

        tx.set(userRef, { 
            'wallet.balance': FieldValue.increment(amount),
            'wallet.points': FieldValue.increment(pointsEarned)
        }, { merge: true });

        // Record Permanent Ledger Entry
        const txRecord = {
            id: transactionRef.id,
            userId: paymentData.userId,
            amount: amount,
            type: 'credit',
            status: 'completed',
            details: paymentData.details || 'Wallet Top-Up',
            serviceType: 'Payment',
            method: 'momo',
            transactionDate: FieldValue.serverTimestamp(),
            reference: reference,
            loyaltyEarned: pointsEarned
        };

        tx.set(transactionRef, txRecord);
        tx.set(subTxRef, txRecord);

        // Handle Automatic Mission Activation
        if (paymentData.missionMetadata) {
            const { type, id } = paymentData.missionMetadata;
            const collectionName = type === 'Ride' ? 'rides' : (type === 'Parcel' ? 'parcels' : 'food_orders');
            const missionRef = adminDb.collection(collectionName).doc(id);

            tx.update(missionRef, { 
                status: type === 'Ride' ? 'searching' : (type === 'Parcel' ? 'requested' : 'pending'),
                paymentStatus: 'paid',
                updatedAt: FieldValue.serverTimestamp()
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
    console.error("[Webhook] Vercel Settlement Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}