import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

/**
 * @fileOverview Universal Settlement Webhook (Admin SDK Powered).
 * Orchestrates financial finality and mission activation server-side.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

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
        const userId = paymentData.userId;
        const walletRef = db.collection('wallets').doc(userId);
        const userRef = db.collection('users').doc(userId);
        const transactionRef = db.collection('transactions').doc();
        const subTxRef = db.collection('users').doc(userId).collection('transactions').doc(transactionRef.id);

        const pointsEarned = Math.floor(amount * 0.1);

        // Update balances
        tx.set(walletRef, { 
            balance: FieldValue.increment(amount),
            points: FieldValue.increment(pointsEarned),
            updatedAt: FieldValue.serverTimestamp() 
        }, { merge: true });

        tx.set(userRef, { 
            'wallet.balance': FieldValue.increment(amount),
            'wallet.points': FieldValue.increment(pointsEarned)
        }, { merge: true });

        // Handle Promo Usage and Influencer Referral (85% Influencer / 15% Admin)
        if (paymentData.promoId) {
            const promoRef = db.collection('promo_codes').doc(paymentData.promoId);
            const promoSnap = await tx.get(promoRef);
            const promoData = promoSnap.data();

            const usageRef = db.collection('promo_usage').doc(`${paymentData.promoId}_${userId}`);
            
            tx.update(promoRef, { usedCount: FieldValue.increment(1) });
            tx.set(usageRef, {
                promoId: paymentData.promoId,
                userId,
                usedCount: FieldValue.increment(1),
                lastUsedAt: FieldValue.serverTimestamp()
            }, { merge: true });

            // Reward Influencer logic updated to 85% Influencer / 15% Admin of discount
            if (promoData?.creatorId && promoData.creatorId !== 'none') {
                const influencerId = promoData.creatorId;
                const discountAmount = Number(paymentData.discountAmount || 0);
                
                if (discountAmount > 0) {
                    const adminCommission = Math.round(discountAmount * 0.15);
                    const influencerYield = discountAmount - adminCommission;

                    const influencerRef = db.collection('influencers').doc(influencerId);
                    const influencerWalletRef = db.collection('wallets').doc(influencerId);
                    const adminWalletRef = db.collection('wallets').doc(ADMIN_UID);

                    tx.update(influencerRef, {
                        promoCodesUsed: FieldValue.increment(1),
                        revenue: FieldValue.increment(influencerYield),
                        balance: FieldValue.increment(influencerYield),
                        lastActivity: FieldValue.serverTimestamp()
                    });
                    
                    tx.set(influencerWalletRef, { 
                        balance: FieldValue.increment(influencerYield), 
                        updatedAt: FieldValue.serverTimestamp() 
                    }, { merge: true });

                    tx.set(adminWalletRef, { 
                        balance: FieldValue.increment(adminCommission), 
                        updatedAt: FieldValue.serverTimestamp() 
                    }, { merge: true });
                }
            }
        }

        const txRecord = {
            id: transactionRef.id,
            userId: userId,
            amount: amount,
            type: 'credit',
            status: 'completed',
            details: paymentData.details || 'Digital Wallet Top-Up',
            serviceType: 'Payment',
            method: 'momo',
            transactionDate: FieldValue.serverTimestamp(),
            reference: reference,
            loyaltyEarned: pointsEarned,
            promoId: paymentData.promoId || null,
            taxApplied: paymentData.taxAmount || 0,
            taxRate: paymentData.taxRate || 0
        };

        tx.set(transactionRef, txRecord);
        tx.set(subTxRef, txRecord);

        // Activate Mission if linked
        if (paymentData.missionMetadata) {
            const { type, id } = paymentData.missionMetadata;
            
            const collectionMap: Record<string, string> = {
                'Ride': 'rides',
                'Parcel': 'parcels',
                'Food': 'food_orders',
                'Bus': 'bus',
                'Handyman': 'handyman_jobs',
                'Nanny': 'nanny_jobs'
            };

            const statusMap: Record<string, string> = {
                'Ride': 'searching',
                'Parcel': 'requested',
                'Food': 'pending',
                'Bus': 'booked',
                'Handyman': 'requested',
                'Nanny': 'requested'
            };

            const collectionName = collectionMap[type] || 'missions';
            const missionRef = db.collection(collectionName).doc(id);

            tx.set(missionRef, { 
                status: statusMap[type] || 'active',
                paymentStatus: 'paid',
                updatedAt: FieldValue.serverTimestamp(),
                promoId: paymentData.promoId || null,
                discount: paymentData.discountAmount || 0,
                taxAmount: paymentData.taxAmount || 0
            }, { merge: true });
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
            body: `Your account has been credited with ₣${amount.toLocaleString()}.`,
            data: { type: 'payment_success' }
        }).catch(() => {});
    }

    return NextResponse.json({ ok: true, status: "Handshake Complete" });

  } catch (error: any) {
    console.error("[Webhook] Protocol Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}