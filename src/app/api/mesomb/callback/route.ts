import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

/**
 * @fileOverview Universal Settlement Webhook (Admin SDK Powered).
 * Orchestrates financial finality and mission activation server-side.
 * Standardized to Node.js runtime for Admin SDK reliability on Vercel.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  
  try {
    const body = await request.json();
    console.log("[Webhook] MeSomb Callback Received:", body);
    
    const reference = body.reference || body.nonce; 
    const success = body.status === 'SUCCESS';
    const amount = Number(body.amount);

    if (!reference) {
        return NextResponse.json({ error: "Missing reference node" }, { status: 400 });
    }

    // 1. Resolve Payment Request Node
    const paymentRequestId = reference.startsWith('EATA_') ? reference.replace('EATA_', '') : reference;
    const paymentRef = db.collection('payment_requests').doc(paymentRequestId);
    const pSnap = await paymentRef.get();

    if (!pSnap.exists) {
        console.warn(`[Webhook] Orphaned reference ignored: ${reference}`);
        return NextResponse.json({ ok: true, message: "Ignored" }); 
    }

    const paymentData = pSnap.data()!;

    // Idempotency check
    if (paymentData.status === 'SUCCESS') {
        return NextResponse.json({ ok: true, message: "Already settled" });
    }

    if (!success) {
        console.log(`[Webhook] Payment FAILED: ${reference}`);
        await paymentRef.update({ 
            status: 'FAILED', 
            failureReason: body.message || 'Gateway rejection.',
            updatedAt: FieldValue.serverTimestamp()
        });
        return NextResponse.json({ ok: true });
    }

    // 2. ATOMIC SETTLEMENT TRANSACTION (Bypassing Rules)
    await db.runTransaction(async (tx) => {
        const walletRef = db.collection('wallets').doc(paymentData.userId);
        const userRef = db.collection('users').doc(paymentData.userId);
        const transactionRef = db.collection('transactions').doc();
        const subTxRef = db.collection('users').doc(paymentData.userId).collection('transactions').doc(transactionRef.id);

        const pointsEarned = Math.floor(amount * 0.1);

        console.log(`[Webhook] Settling Account: ${paymentData.userId} | Amount: ${amount}`);

        tx.set(walletRef, { 
            balance: FieldValue.increment(amount),
            points: FieldValue.increment(pointsEarned),
            updatedAt: FieldValue.serverTimestamp() 
        }, { merge: true });

        tx.set(userRef, { 
            'wallet.balance': FieldValue.increment(amount),
            'wallet.points': FieldValue.increment(pointsEarned)
        }, { merge: true });

        const txRecord = {
            id: transactionRef.id,
            userId: paymentData.userId,
            amount: amount,
            type: 'credit',
            status: 'completed',
            details: paymentData.details || 'Digital Wallet Top-Up',
            serviceType: 'Payment',
            method: 'momo',
            transactionDate: FieldValue.serverTimestamp(),
            reference: reference,
            loyaltyEarned: pointsEarned
        };

        tx.set(transactionRef, txRecord);
        tx.set(subTxRef, txRecord);

        if (paymentData.missionMetadata) {
            const { type, id } = paymentData.missionMetadata;
            const collectionName = type === 'Ride' ? 'rides' : (type === 'Parcel' ? 'parcels' : 'food_orders');
            const missionRef = db.collection(collectionName).doc(id);

            tx.update(missionRef, { 
                status: type === 'Ride' ? 'searching' : (type === 'Parcel' ? 'requested' : 'pending'),
                paymentStatus: 'paid',
                updatedAt: FieldValue.serverTimestamp()
            });
        }

        tx.update(paymentRef, {
            status: "SUCCESS",
            completedAt: FieldValue.serverTimestamp(),
        });
    });

    // 3. Dispatch Push Alert
    const userDoc = await db.collection('users').doc(paymentData.userId).get();
    const fcmToken = userDoc.data()?.fcmToken;
    if (fcmToken) {
        await sendNotification({
            fcmToken,
            title: 'Settlement Confirmed ✅',
            body: `Your EataPay wallet has been credited with ₣${amount.toLocaleString()}.`,
            data: { type: 'payment_success' }
        }).catch(() => {});
    }

    return NextResponse.json({ ok: true, status: "Handshake Complete" });

  } catch (error: any) {
    console.error("[Webhook] Webhook Protocol Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
