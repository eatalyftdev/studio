
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';
import crypto from 'crypto';

/**
 * @fileOverview Hardened MeSomb Webhook Authority.
 * Absolute "Source of Truth" for the EataLyft ecosystem.
 * Implements HMAC signature validation and atomic multi-vertical settlement.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  
  // Immediately acknowledge receipt to MeSomb to prevent dashboard red status
  const okResponse = NextResponse.json({ status: "acknowledged" }, { status: 200 });

  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-mesomb-signature');
    
    if (!rawBody) return okResponse;

    const configSnap = await db.doc('system/settings/payments/mesomb').get();
    const config = configSnap.data();
    const secret = config?.secretKey;

    // 1. SIGNATURE VALIDATION NODE
    if (secret && signature) {
        const computedSignature = crypto
            .createHmac('sha256', secret)
            .update(rawBody)
            .digest('hex');

        if (computedSignature !== signature) {
            console.warn("⚠️ [Webhook] Security Protocol Violation: Signature mismatch.");
            return okResponse;
        }
    }

    const payload = JSON.parse(rawBody);
    const { reference, pk, status, trxamount, fin_trx_id } = payload;
    const lookupRef = reference || pk; // Fallback to pk if reference was null

    if (!lookupRef) return okResponse;

    const transactionRef = db.collection('transactions').doc(lookupRef);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) {
        console.warn(`❌ [Webhook] Orphaned payload detected: ${lookupRef}`);
        return okResponse;
    }

    const txData = txSnap.data()!;

    // 🛡️ IDEMPOTENCY GUARD
    if (txData.status === 'SUCCESS' || txData.status === 'completed') {
        console.log(`ℹ️ [Webhook] Node already finalized: ${lookupRef}`);
        return okResponse;
    }

    // 2. ATOMIC SETTLEMENT TRANSACTION
    if (status === "SUCCESS") {
        await db.runTransaction(async (tx) => {
            const userId = txData.userId;
            const userRef = db.collection('users').doc(userId);
            const walletRef = db.collection('wallets').doc(userId);
            const paymentReqRef = db.collection('payment_requests').doc(lookupRef);

            // Financial Mapping: Use trxamount from gateway for accuracy
            const totalSettled = Number(trxamount || txData.totalAmount);
            const netAmount = Number(txData.amount || totalSettled); 
            const pointsEarned = Math.floor(netAmount * 0.1); // 10% Star Points

            // Update Transaction Ledger
            tx.update(transactionRef, {
                status: 'SUCCESS',
                gatewayTxId: fin_trx_id || null,
                updatedAt: FieldValue.serverTimestamp()
            });

            // Handle Wallet Increments
            if (txData.type === 'credit' || txData.serviceType === 'Top-Up') {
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

            // Mission Activation Protocol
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

        // Push Alert Protocol
        const userDoc = await db.collection('users').doc(txData.userId).get();
        if (userDoc.data()?.fcmToken) {
            sendNotification({
                fcmToken: userDoc.data()!.fcmToken,
                title: 'Settlement Confirmed ✅',
                body: `Successfully synchronized ₣${Number(txData.amount).toLocaleString()}. Your mission node is active.`,
                data: { type: 'payment_success' }
            }).catch(() => {});
        }
    } else if (status === "FAILED") {
        await transactionRef.update({ 
            status: 'FAILED', 
            failureReason: payload.message || 'USSD Timeout/Rejection',
            updatedAt: FieldValue.serverTimestamp() 
        });
    }

    return okResponse;

  } catch (error: any) {
    console.error("⚠️ [Webhook] Fatal Core Failure:", error.message);
    return okResponse;
  }
}
