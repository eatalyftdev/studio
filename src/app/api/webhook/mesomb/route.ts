
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';
import crypto from 'crypto';

/**
 * @fileOverview Definitive MeSomb Webhook Authority (Vercel Native).
 * Implements High-Resiliency Protocol:
 * - HMAC Signature Validation
 * - Immediate 200 OK Handshake (Resolves Dashboard FAILURE)
 * - Dual-Lookup Resolution (Reference + PK Fallback)
 * - Atomic Multi-Vertical Settlement
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  const okResponse = NextResponse.json({ status: "acknowledged", received: true }, { status: 200 });

  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-mesomb-signature');
    
    if (!rawBody) return okResponse;

    // 1. SIGNATURE VALIDATION NODE
    // We prioritize security before any database writes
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
            // We still return 200 to prevent MeSomb retries on unauthorized attempts
            return okResponse;
        }
    }

    let event: any = {};
    try {
        event = JSON.parse(rawBody);
    } catch (e) {
        console.error("[Webhook] Parse Failure: Malformed JSON node.");
        return okResponse;
    }

    const reference = event.reference;
    const gatewayRef = event.pk;
    const status = event.status;

    // 2. RECONCILIATION LOGGING
    // Record the verified signal for audit
    await db.collection('webhook_logs').add({
        reference: reference || gatewayRef || 'ORPHAN_NODE',
        gatewayRef: gatewayRef || null,
        status: status || 'UNKNOWN',
        type: event.type || 'PAYMENT',
        amount: event.trxamount || event.amount || 0,
        raw: event,
        timestamp: Timestamp.now()
    });

    // 3. TRANSACTION RESOLUTION
    let transactionRef = null;
    let txSnap = null;

    if (reference) {
        transactionRef = db.collection('transactions').doc(reference);
        txSnap = await transactionRef.get();
    }

    // FALLBACK: If reference is null or missing, search by gatewayRef (pk)
    if ((!txSnap || !txSnap.exists) && gatewayRef) {
        const fallbackQuery = await db.collection('transactions')
            .where('gatewayRef', '==', gatewayRef)
            .limit(1)
            .get();
        
        if (!fallbackQuery.empty) {
            transactionRef = fallbackQuery.docs[0].ref;
            txSnap = fallbackQuery.docs[0];
        }
    }

    if (!transactionRef || !txSnap || !txSnap.exists) {
        console.warn(`❌ [Webhook] No manifest found for Ref: ${reference} or PK: ${gatewayRef}`);
        return okResponse;
    }

    const txData = txSnap.data()!;

    // IDEMPOTENCY GUARD: Prevent double-crediting
    if (txData.status === 'SUCCESS' || txData.status === 'completed') {
        return okResponse;
    }

    // 4. ATOMIC SETTLEMENT TRANSACTION
    if (status === "SUCCESS") {
        await db.runTransaction(async (tx) => {
            const userId = txData.userId;
            const userRef = db.collection('users').doc(userId);
            const walletRef = db.collection('wallets').doc(userId);
            const paymentReqRef = db.collection('payment_requests').doc(txSnap!.id);

            // Amount Consistency: Use MeSomb's gross trxamount for ledger
            const grossAmount = Number(event.trxamount || txData.totalAmount || txData.amount);
            const netAmount = Number(txData.amount); // What the user requested to deposit/pay
            const pointsEarned = Math.floor(netAmount * 0.1); 

            // Update Transaction Ledger
            tx.update(transactionRef!, {
                status: 'SUCCESS',
                gatewayTxId: event.fin_trx_id || null,
                processedAmount: grossAmount,
                updatedAt: FieldValue.serverTimestamp()
            });

            // Credit Wallet (If TOPUP vertical)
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

            // Mission Activation Node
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
                body: `Successfully processed ₣${Number(event.trxamount || txData.amount).toLocaleString()}. Your mission node is active.`,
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
