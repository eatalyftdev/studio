import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Universal Settlement Webhook (Admin SDK Powered).
 * Orchestrates financial finality and mission activation server-side.
 * Idempotent and rule-bypassing.
 */
export async function POST(request: NextRequest) {
  const db = getDb();
  
  try {
    const body = await request.json();
    console.log("[Webhook] MeSomb Callback Received:", body);
    
    // MeSomb uses 'reference' or 'nonce' based on version
    const reference = body.reference || body.nonce; 
    const success = body.status === 'SUCCESS';
    const amount = Number(body.amount);

    if (!reference) {
        console.error("[Webhook] Received callback with no reference ID.");
        return NextResponse.json({ error: "Missing reference" }, { status: 400 });
    }

    // 1. Resolve Payment Request Node
    // Our logic uses EATA_{requestId} as the reference
    const paymentRequestId = reference.startsWith('EATA_') ? reference.replace('EATA_', '') : reference;
    const paymentRef = db.collection('payment_requests').doc(paymentRequestId);
    const pSnap = await paymentRef.get();

    if (!pSnap.exists) {
        console.warn(`[Webhook] Orphaned reference ignored: ${reference}. Document not found in payment_requests.`);
        return NextResponse.json({ ok: true, message: "Ignored" }); 
    }

    const paymentData = pSnap.data()!;

    // IDEMPOTENCY: Prevent double settlement
    if (paymentData.status === 'SUCCESS') {
        console.log(`[Webhook] Already processed reference: ${reference}`);
        return NextResponse.json({ ok: true, message: "Already processed" });
    }

    if (!success) {
        console.log(`[Webhook] Payment FAILED for reference: ${reference}`);
        await paymentRef.update({ 
            status: 'FAILED', 
            failureReason: body.message || 'Gateway reported failure.',
            updatedAt: FieldValue.serverTimestamp()
        });
        return NextResponse.json({ ok: true });
    }

    // 2. ATOMIC SETTLEMENT TRANSACTION (Bypassing Client Rules)
    await db.runTransaction(async (tx) => {
        const walletRef = db.collection('wallets').doc(paymentData.userId);
        const userRef = db.collection('users').doc(paymentData.userId);
        const transactionRef = db.collection('transactions').doc();
        const subTxRef = db.collection('users').doc(paymentData.userId).collection('transactions').doc(transactionRef.id);

        // Loyalty: Earn 1 Star for every 10₣ spent
        const pointsEarned = Math.floor(amount * 0.1);

        console.log(`[Webhook] Crediting Wallet: ${paymentData.userId} | Amount: ${amount}`);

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
            details: paymentData.details || 'Digital Wallet Top-Up',
            serviceType: 'Payment',
            method: 'momo',
            transactionDate: FieldValue.serverTimestamp(),
            reference: reference,
            loyaltyEarned: pointsEarned
        };

        tx.set(transactionRef, txRecord);
        tx.set(subTxRef, txRecord);

        // Handle Automatic Mission Activation if metadata exists
        if (paymentData.missionMetadata) {
            const { type, id } = paymentData.missionMetadata;
            const collectionName = type === 'Ride' ? 'rides' : (type === 'Parcel' ? 'parcels' : 'food_orders');
            const missionRef = db.collection(collectionName).doc(id);

            console.log(`[Webhook] Activating Mission: ${type} #${id}`);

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

    // 3. Dispatch Push Confirmation to User
    const userDoc = await db.collection('users').doc(paymentData.userId).get();
    const fcmToken = userDoc.data()?.fcmToken;
    if (fcmToken) {
        await sendNotification({
            fcmToken,
            title: 'Payment Successful! ✅',
            body: `Your wallet has been credited with ₣${amount.toLocaleString()}.`,
            data: { type: 'payment_success' }
        }).catch(err => console.error("[Webhook] Notification failed:", err.message));
    }

    return NextResponse.json({ ok: true, status: "Settled" });

  } catch (error: any) {
    console.error("[Webhook] Fatal Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
