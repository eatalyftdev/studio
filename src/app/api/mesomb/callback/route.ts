
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

/**
 * @fileOverview Universal Ecosystem Settlement Webhook.
 * Orchestrates financial finality across all verticals: Ride, Food, Parcel, and Wallet.
 * Powered by Admin SDK to ensure ledger integrity.
 * Now handles 1% Gateway Surcharge Protocol and Failed Transaction Audit.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

export async function POST(request: NextRequest) {
  const db = getDb();
  
  try {
    const body = await request.json();
    console.log("[Webhook] MeSomb Core Callback Received:", body);
    
    const reference = body.reference; 
    const success = body.status === 'SUCCESS';
    const totalPaid = Number(body.amount);

    if (!reference) {
        return NextResponse.json({ error: "Missing reference node" }, { status: 400 });
    }

    // 1. Resolve Payment Manifest
    const paymentRef = db.collection('payment_requests').doc(reference);
    const pSnap = await paymentRef.get();

    if (!pSnap.exists) {
        console.warn(`[Webhook] Orphaned reference ignored: ${reference}`);
        return NextResponse.json({ ok: true, message: "Ignored" }); 
    }

    const paymentData = pSnap.data()!;

    if (paymentData.status === 'SUCCESS') {
        return NextResponse.json({ ok: true, message: "Already settled" });
    }

    if (!success) {
        console.log(`[Webhook] Payment FAILED: ${reference}`);
        
        const batch = db.batch();
        
        // Update payment request status
        batch.update(paymentRef, { 
            status: 'FAILED', 
            failureReason: body.message || 'Gateway rejection.',
            updatedAt: FieldValue.serverTimestamp()
        });

        // Record failed transaction in the global ledger
        const transactionRef = db.collection('transactions').doc();
        batch.set(transactionRef, {
            id: transactionRef.id,
            userId: paymentData.userId,
            amount: totalPaid,
            type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
            status: 'failed',
            details: `FAILED: ${paymentData.details || 'System Settlement'}`,
            serviceType: paymentData.missionMetadata?.type || 'Top-Up',
            method: 'momo',
            transactionDate: FieldValue.serverTimestamp(),
            reference: reference,
            error: body.message || 'Gateway rejection'
        });

        // Mirror to user's sub-collection for personal history
        const subTxRef = db.collection('users').doc(paymentData.userId).collection('transactions').doc(transactionRef.id);
        batch.set(subTxRef, {
            id: transactionRef.id,
            amount: totalPaid,
            type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
            status: 'failed',
            details: `FAILED: ${paymentData.details || 'System Settlement'}`,
            serviceType: paymentData.missionMetadata?.type || 'Top-Up',
            transactionDate: FieldValue.serverTimestamp(),
        });

        await batch.commit();
        return NextResponse.json({ ok: true });
    }

    // 2. ATOMIC ECOSYSTEM SETTLEMENT
    await db.runTransaction(async (tx) => {
        const userId = paymentData.userId;
        const walletRef = db.collection('wallets').doc(userId);
        const userRef = db.collection('users').doc(userId);
        const transactionRef = db.collection('transactions').doc();
        const subTxRef = db.collection('users').doc(userId).collection('transactions').doc(transactionRef.id);

        // Protocol: Net amount is the value actually credited to the user/mission
        const netAmount = paymentData.netAmount || totalPaid;
        const gatewayFee = paymentData.gatewayFee || 0;
        
        // Calculate points based on the NET amount (value provided to user)
        const pointsEarned = Math.floor(netAmount * 0.1);

        // NODE A: WALLET TOPUP PROTOCOL
        if (paymentData.type === 'TOPUP') {
            tx.update(walletRef, { 
                balance: FieldValue.increment(netAmount),
                points: FieldValue.increment(pointsEarned),
                updatedAt: FieldValue.serverTimestamp() 
            });
            tx.update(userRef, { 
                'wallet.balance': FieldValue.increment(netAmount),
                'wallet.points': FieldValue.increment(pointsEarned)
            });
        }

        // NODE B: MISSION ACTIVATION PROTOCOL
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

            const missionRef = db.collection(collectionMap[type] || 'missions').doc(id);
            
            tx.update(missionRef, { 
                status: statusMap[type] || 'active',
                paymentStatus: 'paid',
                updatedAt: FieldValue.serverTimestamp(),
                promoId: paymentData.promoId || null,
                discount: paymentData.discountAmount || 0,
                taxAmount: paymentData.taxAmount || 0,
                gatewayFee: gatewayFee // Log fee in mission node
            });
        }

        // NODE C: GLOBAL LEDGER REGISTRY
        const txRecord = {
            id: transactionRef.id,
            userId: userId,
            amount: totalPaid,
            netAmount: netAmount,
            gatewayFee: gatewayFee,
            type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
            status: 'completed',
            details: paymentData.details || 'System Settlement',
            serviceType: paymentData.missionMetadata?.type || 'Top-Up',
            method: 'momo',
            transactionDate: FieldValue.serverTimestamp(),
            reference: reference,
            loyaltyEarned: pointsEarned
        };

        tx.set(transactionRef, txRecord);
        tx.set(subTxRef, txRecord);

        tx.update(paymentRef, {
            status: "SUCCESS",
            completedAt: FieldValue.serverTimestamp(),
        });
    });

    // 3. Dispatch Notification
    const userDoc = await db.collection('users').doc(paymentData.userId).get();
    const fcmToken = userDoc.data()?.fcmToken;
    if (fcmToken) {
        await sendNotification({
            fcmToken,
            title: 'Settlement Confirmed ✅',
            body: `Your payment of ₣${totalPaid.toLocaleString()} was successful.`,
            data: { type: 'payment_success' }
        }).catch(() => {});
    }

    return NextResponse.json({ ok: true, status: "Protocol Finalized" });

  } catch (error: any) {
    console.error("[Webhook] Fatal Failure:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
