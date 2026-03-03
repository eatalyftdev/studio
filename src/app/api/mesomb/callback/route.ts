import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

/**
 * @fileOverview Universal Ecosystem Settlement Webhook (Vercel Native).
 * The absolute authority for financial finality in the EataLyft grid.
 * Synchronizes MeSomb results with Firestore ledger and mission nodes.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  
  try {
    const body = await request.json();
    console.log("[Webhook] MeSomb Callback Received:", body);
    
    // MeSomb Standard Payload: reference matches our paymentRequestId
    const reference = body.reference; 
    const success = body.status === 'SUCCESS';
    const totalPaid = Number(body.amount);
    const gatewayTxId = body.transactionId;

    if (!reference) {
        return NextResponse.json({ error: "Missing reference node" }, { status: 400 });
    }

    // 1. Resolve Global Ledger Node
    const transactionRef = db.collection('transactions').doc(reference);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) {
        console.warn(`[Webhook] Unrecognized reference ignored: ${reference}`);
        return NextResponse.json({ ok: true, message: "Reference not in ledger" }); 
    }

    const txData = txSnap.data()!;

    if (txData.status === 'completed') {
        return NextResponse.json({ ok: true, message: "Already settled" });
    }

    // 2. Handle Failure Case
    if (!success) {
        const batch = db.batch();
        batch.update(transactionRef, { 
            status: 'failed', 
            error: body.message || 'USSD Rejected',
            updatedAt: FieldValue.serverTimestamp()
        });
        
        const paymentRef = db.collection('payment_requests').doc(reference);
        batch.update(paymentRef, { status: 'FAILED', failureReason: body.message, updatedAt: FieldValue.serverTimestamp() });
        
        await batch.commit();
        return NextResponse.json({ ok: true });
    }

    // 3. ATOMIC ECOSYSTEM SETTLEMENT
    await db.runTransaction(async (tx) => {
        const userId = txData.userId;
        const userRef = db.collection('users').doc(userId);
        const walletRef = db.collection('wallets').doc(userId);
        const paymentRef = db.collection('payment_requests').doc(reference);
        
        const pSnap = await tx.get(paymentRef);
        const paymentManifest = pSnap.exists ? pSnap.data() : null;

        // Protocol: 10% Loyalty Points
        const pointsEarned = Math.floor(totalPaid * 0.1);

        // NODE A: WALLET TOPUP PROTOCOL
        if (txData.serviceType === 'Top-Up' || txData.type === 'credit') {
            tx.set(walletRef, { 
                balance: FieldValue.increment(totalPaid),
                points: FieldValue.increment(pointsEarned),
                updatedAt: FieldValue.serverTimestamp() 
            }, { merge: true });
            
            tx.update(userRef, { 
                'wallet.balance': FieldValue.increment(totalPaid),
                'wallet.points': FieldValue.increment(pointsEarned)
            });
        }

        // NODE B: MISSION ACTIVATION PROTOCOL
        if (paymentManifest?.missionMetadata) {
            const { type, id } = paymentManifest.missionMetadata;
            
            const collectionMap: Record<string, string> = {
                'Ride': 'rides',
                'Parcel': 'parcels',
                'Food': 'food_orders',
                'Bus': 'bus',
                'Handyman': 'handyman_jobs',
                'Nanny': 'nanny_jobs',
                'Hotel': 'hotel_bookings'
            };

            const statusMap: Record<string, string> = {
                'Ride': 'searching',
                'Parcel': 'requested',
                'Food': 'pending',
                'Bus': 'booked',
                'Handyman': 'requested',
                'Nanny': 'requested',
                'Hotel': 'booked'
            };

            const missionRef = db.collection(collectionMap[type] || 'missions').doc(id);
            
            tx.update(missionRef, { 
                status: statusMap[type] || 'active',
                paymentStatus: 'paid',
                updatedAt: FieldValue.serverTimestamp(),
                promoId: paymentManifest.promoId || null,
                discount: paymentManifest.discountAmount || 0,
                taxAmount: paymentManifest.taxAmount || 0
            });
        }

        // NODE C: FINALIZE LEDGER
        tx.update(transactionRef, {
            status: 'completed',
            gatewayTxId: gatewayTxId,
            loyaltyEarned: pointsEarned,
            updatedAt: FieldValue.serverTimestamp()
        });

        tx.update(paymentRef, {
            status: "SUCCESS",
            completedAt: FieldValue.serverTimestamp(),
        });

        // Mirror to user history
        const userTxRef = db.collection('users').doc(userId).collection('transactions').doc(reference);
        tx.set(userTxRef, {
            ...txData,
            status: 'completed',
            transactionDate: FieldValue.serverTimestamp()
        }, { merge: true });
    });

    // 4. Dispatch Notification
    const userDoc = await db.collection('users').doc(txData.userId).get();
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
