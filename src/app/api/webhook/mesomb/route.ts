import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';
import crypto from 'crypto';

/**
 * @fileOverview Definitive MeSomb Webhook Authority.
 * Features:
 * - HMAC Signature Validation (if secret provided)
 * - Reconciliation Logging (webhook_logs collection)
 * - Atomic Multi-Vertical Settlement
 * - Always-200 Fail-safe Protocol
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  
  // Rule 1: Immediate acknowledgment to prevent gateway timeouts
  const okResponse = NextResponse.json({ status: "acknowledged" }, { status: 200 });

  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-mesomb-signature');
    
    if (!rawBody) return okResponse;

    let event: any = {};
    try {
        event = JSON.parse(rawBody);
    } catch (e) {
        console.error("[Webhook] Parse Failure: Malformed JSON node.");
        return okResponse;
    }

    const reference = event.reference || event.pk;
    const status = event.status;

    // 1. RECONCILIATION LOGGING
    // Record every incoming signal for manual audit if necessary
    await db.collection('webhook_logs').add({
        reference: reference || 'ORPHAN_NODE',
        status: status || 'UNKNOWN',
        type: event.type || 'PAYMENT',
        amount: event.trxamount || event.amount || 0,
        raw: event,
        timestamp: Timestamp.now()
    });

    // 2. SIGNATURE VALIDATION NODE
    const configSnap = await db.doc('system/settings/payments/mesomb').get();
    const config = configSnap.data();
    const secret = process.env.MESOMB_WEBHOOK_SECRET || config?.secretKey;

    if (secret && signature) {
        const computedSignature = crypto
            .createHmac('sha256', secret)
            .update(rawBody)
            .digest('hex');

        if (computedSignature !== signature) {
            console.warn("⚠️ [Webhook] Security Protocol Violation: Signature mismatch detected.");
            return okResponse;
        }
    }

    if (!reference) return okResponse;

    // 3. TRANSACTION LOOKUP & IDEMPOTENCY
    const transactionRef = db.collection('transactions').doc(reference);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) {
        console.warn(`❌ [Webhook] Orphaned payload detected for Ref: ${reference}`);
        return okResponse;
    }

    const txData = txSnap.data()!;

    // Prevent double-crediting
    if (txData.status === 'SUCCESS' || txData.status === 'completed') {
        console.log(`ℹ️ [Webhook] Node already finalized: ${reference}`);
        return okResponse;
    }

    // 4. ATOMIC SETTLEMENT TRANSACTION
    if (status === "SUCCESS") {
        await db.runTransaction(async (tx) => {
            const userId = txData.userId;
            const userRef = db.collection('users').doc(userId);
            const walletRef = db.collection('wallets').doc(userId);
            const paymentReqRef = db.collection('payment_requests').doc(reference);

            // Calculate yield nodes
            const netAmount = Number(txData.amount); 
            const pointsEarned = Math.floor(netAmount * 0.1); 

            // Update Transaction Hub
            tx.update(transactionRef, {
                status: 'SUCCESS',
                gatewayTxId: event.fin_trx_id || null,
                updatedAt: FieldValue.serverTimestamp()
            });

            // Credit Wallet (if Top-Up)
            if (txData.type === 'credit' || txData.serviceType === 'Top-Up' || txData.type === 'wallet') {
                tx.set(walletRef, { 
                    balance: FieldValue.increment(netAmount),
                    points: FieldValue.increment(pointsEarned),
                    updatedAt: FieldValue.serverTimestamp() 
                }, { merge: true });
                
                tx.update(userRef, { 
                    'wallet.balance': FieldValue.increment(netAmount),
                    'wallet.points': FieldValue.increment(pointsEarned)
                });
            }

            // Mission Activation logic
            const prSnap = await tx.get(paymentReqRef);
            if (prSnap.exists && prSnap.data()?.missionMetadata) {
                const { type: mType, id: mId } = prSnap.data()!.missionMetadata;
                const collMap: Record<string, string> = {
                    'Ride': 'rides', 'Parcel': 'parcels', 'Food': 'food_orders',
                    'Bus': 'bus', 'Handyman': 'handyman_jobs', 'Nanny': 'nanny_jobs', 'Hotel': 'hotel_bookings'
                };
                const statusMap: Record<string, string> = {
                    'Ride': 'searching', 'Parcel': 'requested', 'Food': 'pending',
                    'Bus': 'booked', 'Handyman': 'requested', 'Nanny': 'requested', 'Hotel': 'booked'
                };

                const missionCol = collMap[mType] || 'missions';
                tx.update(db.collection(missionCol).doc(mId), { 
                    status: statusMap[mType] || 'active',
                    paymentStatus: 'paid',
                    updatedAt: FieldValue.serverTimestamp()
                });
            }

            if (prSnap.exists) {
                tx.update(paymentReqRef, { status: "SUCCESS", completedAt: FieldValue.serverTimestamp() });
            }
        });

        // 5. DISPATCH SUCCESS NOTIFICATION
        const userDoc = await db.collection('users').doc(txData.userId).get();
        if (userDoc.data()?.fcmToken) {
            sendNotification({
                fcmToken: userDoc.data()!.fcmToken,
                title: 'Settlement Synchronized! ✅',
                body: `Successfully processed ₣${Number(txData.amount).toLocaleString()}. Your mission node is active.`,
                data: { type: 'payment_success' }
            }).catch(() => {});
        }
    } else if (status === "FAILED") {
        await transactionRef.update({ 
            status: 'FAILED', 
            failureReason: event.message || 'USSD Rejection or Timeout',
            updatedAt: FieldValue.serverTimestamp() 
        });
    }

    return okResponse;

  } catch (error: any) {
    console.error("⚠️ [Webhook] Fatal Node Failure:", error.message);
    return okResponse;
  }
}
