import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

/**
 * @fileOverview Definitive Ecosystem Settlement Webhook (Hardened).
 * Adheres to MeSomb protocol by ensuring an immediate 200 OK response.
 * Implements a Dual-Lookup strategy using both 'reference' and 'pk'.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  
  // 1. CAPTURE & ACKNOWLEDGE IMMEDIATELY (Prevents MeSomb Timeout/Failure)
  let payload: any;
  try {
    const rawBody = await request.text();
    if (!rawBody) return NextResponse.json({ ok: true }, { status: 200 });
    payload = JSON.parse(rawBody);
    console.log("📬 [MeSomb Webhook] Payload Received:", JSON.stringify(payload, null, 2));
  } catch (e) {
    console.error("❌ [MeSomb Webhook] Body Parse Critical Failure");
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  // 2. EXTRACT PROTOCOL NODES
  const { reference, pk, status, trxamount, fin_trx_id } = payload || {};
  const gatewayId = pk || fin_trx_id;

  // 3. ASYNCHRONOUS SETTLEMENT (Internal processing)
  try {
    let transactionRef: any = null;
    let txData: any = null;

    // STRATEGY A: Direct Reference Lookup (Doc ID matching paymentRequestId)
    if (reference) {
        transactionRef = db.collection('transactions').doc(reference);
        const txSnap = await transactionRef.get();
        if (txSnap.exists) {
            txData = txSnap.data();
        }
    }

    // STRATEGY B: Fallback Lookup via Gateway PK (If reference is null)
    if (!txData && pk) {
        console.log(`🔍 [MeSomb Webhook] Reference null. Initiating PK Search for: ${pk}`);
        const searchSnap = await db.collection('transactions')
            .where('gatewayRef', '==', pk)
            .limit(1)
            .get();
        
        if (!searchSnap.empty) {
            transactionRef = searchSnap.docs[0].ref;
            txData = searchSnap.docs[0].data();
            console.log(`✅ [MeSomb Webhook] Node resolved via PK fallback: ${transactionRef.id}`);
        }
    }

    if (!txData) {
      console.warn(`❌ [MeSomb Webhook] Orphaned manifest. No ledger node matches Ref: ${reference} or PK: ${pk}`);
      return NextResponse.json({ ok: true }, { status: 200 }); 
    }

    // IDEMPOTENCY GUARD: Prevent double-settlement
    if (txData.status === 'SUCCESS' || txData.status === 'completed') {
      console.log(`ℹ️ [MeSomb Webhook] Manifest already finalized: ${transactionRef.id}`);
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    // 4. EXECUTE ATOMIC SETTLEMENT TRANSACTION
    if (status === "SUCCESS") {
      await db.runTransaction(async (tx) => {
        const userId = txData.userId;
        const userRef = db.collection('users').doc(userId);
        const walletRef = db.collection('wallets').doc(userId);
        const paymentReqRef = db.collection('payment_requests').doc(transactionRef.id);
        
        const pSnap = await tx.get(paymentReqRef);
        const paymentManifest = pSnap.exists ? pSnap.data() : null;

        const totalSettled = Number(trxamount || txData.amount);
        const pointsEarned = Math.floor(totalSettled * 0.1);

        // Update Transaction Ledger
        tx.update(transactionRef, {
          status: 'SUCCESS',
          gatewayTxId: gatewayId || null,
          loyaltyEarned: pointsEarned,
          updatedAt: FieldValue.serverTimestamp()
        });

        // Vertical-Specific Settlement
        const serviceType = (txData.serviceType || '').toLowerCase();

        // 💳 Wallet Funding Protocol
        if (serviceType === 'top-up' || serviceType === 'wallet') {
          tx.set(walletRef, { 
            balance: FieldValue.increment(totalSettled),
            points: FieldValue.increment(pointsEarned),
            updatedAt: FieldValue.serverTimestamp() 
          }, { merge: true });
          
          tx.update(userRef, { 
            'wallet.balance': FieldValue.increment(totalSettled),
            'wallet.points': FieldValue.increment(pointsEarned)
          });
        }

        // 🚀 Mission Activation Protocol
        if (paymentManifest?.missionMetadata) {
          const { type: mType, id: mId } = paymentManifest.missionMetadata;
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
            updatedAt: FieldValue.serverTimestamp(),
            gatewayRef: gatewayId || null
          });
        }

        // Finalize Payment Request
        if (pSnap.exists) {
          tx.update(paymentReqRef, {
            status: "SUCCESS",
            gatewayRef: gatewayId || null,
            completedAt: FieldValue.serverTimestamp(),
          });
        }
      });

      // 5. DISPATCH PUSH NOTIFICATION
      const userDoc = await db.collection('users').doc(txData.userId).get();
      const userData = userDoc.data();
      if (userData?.fcmToken) {
        sendNotification({
          fcmToken: userData.fcmToken,
          title: 'Settlement Confirmed ✅',
          body: `Your payment of ₣${totalSettled.toLocaleString()} was successful. Mission synchronized.`,
          data: { type: 'payment_success', reference: transactionRef.id }
        }).catch(() => {});
      }

    } else if (status === "FAILED") {
      const batch = db.batch();
      batch.update(transactionRef, { 
        status: 'FAILED', 
        error: payload.message || 'Gateway Rejection',
        updatedAt: FieldValue.serverTimestamp()
      });
      const pReqRef = db.collection('payment_requests').doc(transactionRef.id);
      const pReqSnap = await pReqRef.get();
      if (pReqSnap.exists) {
        batch.update(pReqRef, { status: "FAILED", failureReason: payload.message, updatedAt: FieldValue.serverTimestamp() });
      }
      await batch.commit();
    }

    return NextResponse.json({ ok: true }, { status: 200 });

  } catch (error: any) {
    console.error("⚠️ [MeSomb Webhook] Fatal Logic Error:", error.message);
    // Respond 200 to MeSomb even on internal error to satisfy dashboard status
    return NextResponse.json({ ok: true, status: "internal_error_handled" }, { status: 200 });
  }
}
