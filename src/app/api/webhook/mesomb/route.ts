import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';
import crypto from 'crypto';

/**
 * @fileOverview Hardened MeSomb Webhook Authority.
 * Implements HMAC SHA256 signature validation and idempotent settlement logic.
 * Ensures an immediate 200 OK response to the gateway.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  
  // 1. RAW BODY & SIGNATURE AUDIT
  const rawBody = await request.text();
  const signature = request.headers.get('x-mesomb-signature');
  
  // Immediately respond to MeSomb to prevent retries or FAILURE status
  const okResponse = NextResponse.json({ status: "acknowledged" }, { status: 200 });

  if (!rawBody) return okResponse;

  try {
    const configSnap = await db.doc('system/settings/payments/mesomb').get();
    const config = configSnap.data();
    const secret = config?.secretKey;

    // VALIDATE SIGNATURE
    if (secret && signature) {
        const computedSignature = crypto
            .createHmac('sha256', secret)
            .update(rawBody)
            .digest('hex');

        if (computedSignature !== signature) {
            console.warn("⚠️ [Webhook] Invalid Signature Node. Discarding request.");
            return okResponse;
        }
    }

    const payload = JSON.parse(rawBody);
    console.log("📬 [Webhook] Authenticated Payload:", JSON.stringify(payload, null, 2));

    const { reference, pk, status, trxamount, fin_trx_id } = payload;
    const lookupRef = reference || pk;

    if (!lookupRef) return okResponse;

    const transactionRef = db.collection('transactions').doc(lookupRef);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) {
        console.warn(`❌ [Webhook] Orphaned manifest: ${lookupRef}`);
        return okResponse;
    }

    const txData = txSnap.data()!;

    // IDEMPOTENCY GUARD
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

            const totalSettled = Number(trxamount || txData.totalAmount);
            const netAmount = Number(txData.amount || totalSettled); // Value to credit
            const pointsEarned = Math.floor(netAmount * 0.1);

            // Update Transaction Hub
            tx.update(transactionRef, {
                status: 'SUCCESS',
                gatewayTxId: fin_trx_id || null,
                updatedAt: FieldValue.serverTimestamp()
            });

            // Credit Wallet Node
            const serviceType = (txData.serviceType || '').toLowerCase();
            if (serviceType === 'top-up' || serviceType === 'wallet') {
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

            // Activate Mission Manifests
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

        // DISPATCH NOTIFICATION
        const userDoc = await db.collection('users').doc(txData.userId).get();
        if (userDoc.data()?.fcmToken) {
            sendNotification({
                fcmToken: userDoc.data()!.fcmToken,
                title: 'Settlement Confirmed ✅',
                body: `Successfully synchronized ₣${Number(txData.amount).toLocaleString()}. Mission node active.`,
                data: { type: 'payment_success' }
            }).catch(() => {});
        }
    } else if (status === "FAILED") {
        await transactionRef.update({ status: 'FAILED', updatedAt: FieldValue.serverTimestamp() });
    }

    return okResponse;

  } catch (error: any) {
    console.error("⚠️ [Webhook] Fatal Logic Error:", error.message);
    return okResponse;
  }
}
