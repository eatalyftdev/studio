import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';
import crypto from 'crypto';

/**
 * @fileOverview Authoritative MeSomb Webhook Terminal (Vercel Native).
 * Implements Production-Ready Security & Reconciliation:
 * - HMAC Signature Verification (SHA256)
 * - Immediate 200 OK Handshake
 * - Reconciliation Ledger (webhook_logs)
 * - Atomic Multi-Vertical Settlement
 * - Influencer 65/35 Yield Split
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

export async function POST(request: NextRequest) {
  const db = getDb();
  const okResponse = NextResponse.json({ status: "acknowledged", received: true }, { status: 200 });

  if (!db) {
      console.error("❌ [Webhook] Database node offline. Discarding packet.");
      return okResponse; // Always return 200 to MeSomb even on failure
  }

  try {
    const rawBody = await request.text();
    if (!rawBody) return okResponse;

    const signature = request.headers.get('x-mesomb-signature');
    const configSnap = await db.doc('system/settings/payments/mesomb').get();
    const config = configSnap.data();
    const secret = process.env.MESOMB_WEBHOOK_SECRET || config?.secretKey;

    // 1. SIGNATURE VERIFICATION PROTOCOL
    if (secret && signature) {
        const computedSignature = crypto
            .createHmac('sha256', secret)
            .update(rawBody)
            .digest('hex');

        if (computedSignature !== signature) {
            console.warn("❌ [Webhook] Authorization Rejection: Signature mismatch.");
            return okResponse;
        }
    }

    const event = JSON.parse(rawBody);
    const reference = event.reference || event.pk;
    const status = event.status;

    // 2. RECONCILIATION LOGGING
    await db.collection('webhook_logs').add({
        reference: reference || 'ORPHAN_NODE',
        gatewayRef: event.pk || null,
        status: status || 'UNKNOWN',
        type: event.type || 'PAYMENT',
        amount: event.trxamount || event.amount || 0,
        raw: event,
        timestamp: Timestamp.now()
    }).catch(err => console.error("[Webhook] Logger Failure:", err.message));

    if (!reference) return okResponse;

    // 3. TRANSACTION RESOLUTION & SETTLEMENT
    const transactionRef = db.collection('transactions').doc(reference);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) {
        console.warn(`❌ [Webhook] No manifest found for Ref: ${reference}`);
        return okResponse;
    }

    const txData = txSnap.data()!;
    if (txData.status === 'SUCCESS' || txData.status === 'completed') {
        return okResponse; // Idempotency Guard
    }

    // 4. ATOMIC SETTLEMENT TRANSACTION
    if (status === "SUCCESS") {
        await db.runTransaction(async (tx) => {
            const userId = txData.userId;
            if (!userId) return;

            const userRef = db.collection('users').doc(userId);
            const walletRef = db.collection('wallets').doc(userId);
            const paymentReqRef = db.collection('payment_requests').doc(reference);

            const netAmount = Number(txData.amount || event.amount || 0);
            const pointsEarned = Math.floor(netAmount * 0.1); 

            // Update Ledger
            tx.update(transactionRef, {
                status: 'SUCCESS',
                gatewayTxId: event.fin_trx_id || null,
                processedAt: FieldValue.serverTimestamp(),
                updatedAt: FieldValue.serverTimestamp()
            });

            // Credit Wallet (If TOPUP vertical)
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

            // Mission Activation Node
            const prSnap = await tx.get(paymentReqRef);
            if (prSnap.exists() && prSnap.data()?.missionMetadata) {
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
                const missionRef = db.collection(missionCol).doc(mId);
                
                tx.update(missionRef, { 
                    status: statusMap[mType] || 'active',
                    paymentStatus: 'paid',
                    updatedAt: FieldValue.serverTimestamp()
                });

                // INFLUENCER REWARD PROTOCOL (65% Influencer / 35% Admin)
                const promoId = prSnap.data()?.promoId;
                const discountAmount = Number(prSnap.data()?.discountAmount || 0);
                
                if (promoId && discountAmount > 0) {
                    const promoSnap = await tx.get(db.collection('promo_codes').doc(promoId));
                    const promoData = promoSnap.data();
                    
                    if (promoData?.creatorId && promoData.creatorId !== 'none') {
                        const influencerId = promoData.creatorId;
                        const adminCommission = Math.round(discountAmount * 0.35); // 35% Admin
                        const influencerYield = discountAmount - adminCommission; // 65% Influencer

                        const influencerRef = db.collection('influencers').doc(influencerId);
                        const influencerWalletRef = db.collection('wallets').doc(influencerId);
                        const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

                        tx.update(influencerRef, {
                            revenue: FieldValue.increment(influencerYield),
                            balance: FieldValue.increment(influencerYield),
                            lastActivity: FieldValue.serverTimestamp()
                        });
                        tx.set(influencerWalletRef, { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                        tx.set(adminWalletRef, { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                    }
                }
            }

            if (prSnap.exists()) {
                tx.update(paymentReqRef, { status: "SUCCESS", completedAt: FieldValue.serverTimestamp() });
            }
        });

        // 5. DISPATCH SUCCESS ALERT
        const userDoc = await db.collection('users').doc(txData.userId).get();
        if (userDoc.data()?.fcmToken) {
            sendNotification({
                fcmToken: userDoc.data()!.fcmToken,
                title: 'Settlement Synchronized! ✅',
                body: `Successfully processed ₣${Number(event.trxamount || event.amount).toLocaleString()}. Your mission node is active.`,
                data: { type: 'payment_success' }
            }).catch(() => {});
        }
    } else if (status === "FAILED") {
        await transactionRef.update({ 
            status: 'FAILED', 
            failureReason: event.message || 'USSD Rejection',
            updatedAt: FieldValue.serverTimestamp() 
        });
    }

    return okResponse;

  } catch (error: any) {
    console.error("⚠️ [Webhook] Fatal Node Failure:", error.message);
    return okResponse;
  }
}
