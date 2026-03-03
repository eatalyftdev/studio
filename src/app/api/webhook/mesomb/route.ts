import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';

/**
 * @fileOverview Definitive Ecosystem Settlement Webhook (Vercel Native).
 * The absolute authority for financial finality in the EataLyft grid.
 * 
 * DESIGN PRINCIPLES:
 * 1. Always return 200 OK to MeSomb to prevent retry-loops/disabling.
 * 2. Atomic settlement via Firestore Transactions.
 * 3. Support for all verticals: Wallet, Ride, Food, Parcel, Hotel, etc.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const db = getDb();
  
  // 1. Capture payload immediately
  let body: any;
  try {
    body = await request.json();
    console.log("📬 [MeSomb Webhook] Payload Received:", JSON.stringify(body, null, 2));
  } catch (e) {
    console.error("❌ [MeSomb Webhook] Failed to parse JSON body");
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  const { reference, status, transactionId } = body || {};

  // 2. Validate Reference Manifest
  if (!reference) {
    console.log("⚠️ [MeSomb Webhook] Missing reference node. Discarding.");
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  try {
    // 3. Resolve Transaction Manifest from Ledger
    const transactionRef = db.collection('transactions').doc(reference);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) {
      console.warn(`❌ [MeSomb Webhook] Transaction not found in ledger: ${reference}`);
      return NextResponse.json({ ok: true }, { status: 200 }); 
    }

    const txData = txSnap.data()!;

    // IDEMPOTENCY GUARD: Skip if already processed
    if (txData.status === 'SUCCESS' || txData.status === 'completed') {
      console.log(`ℹ️ [MeSomb Webhook] Transaction already settled: ${reference}`);
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    // 4. PROCESS STATUS BRANCHES
    if (status === "SUCCESS") {
      await db.runTransaction(async (tx) => {
        const userId = txData.userId;
        const userRef = db.collection('users').doc(userId);
        const walletRef = db.collection('wallets').doc(userId);
        const paymentRef = db.collection('payment_requests').doc(reference);
        
        const pSnap = await tx.get(paymentRef);
        const paymentManifest = pSnap.exists ? pSnap.data() : null;

        const totalPaid = Number(body.amount);
        const pointsEarned = Math.floor(totalPaid * 0.1);

        // NODE A: Ledger Update
        tx.update(transactionRef, {
          status: 'SUCCESS',
          gatewayTxId: transactionId || null,
          loyaltyEarned: pointsEarned,
          updatedAt: FieldValue.serverTimestamp()
        });

        // NODE B: Vertical Settlement (Wallet / Missions)
        const type = (txData.type || '').toLowerCase();
        const serviceType = (txData.serviceType || '').toLowerCase();

        // 💳 Wallet Funding Protocol
        if (type === 'credit' || serviceType === 'top-up' || serviceType === 'wallet') {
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

        // 🚀 Mission Activation Protocol
        if (paymentManifest?.missionMetadata) {
          const { type: missionType, id: missionId } = paymentManifest.missionMetadata;
          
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

          const missionCollection = collectionMap[missionType] || 'missions';
          const missionRef = db.collection(missionCollection).doc(missionId);
          
          tx.update(missionRef, { 
            status: statusMap[missionType] || 'active',
            paymentStatus: 'paid',
            updatedAt: FieldValue.serverTimestamp(),
            gatewayRef: transactionId || null
          });
        }

        // NODE C: Payment Request Finalization
        if (pSnap.exists) {
          tx.update(paymentRef, {
            status: "SUCCESS",
            gatewayRef: transactionId || null,
            completedAt: FieldValue.serverTimestamp(),
          });
        }
      });

      console.log(`✅ [MeSomb Webhook] Atomic settlement finalized for: ${reference}`);

      // 5. Notify User Node
      const userDoc = await db.collection('users').doc(txData.userId).get();
      const fcmToken = userDoc.data()?.fcmToken;
      if (fcmToken) {
        await sendNotification({
          fcmToken,
          title: 'Settlement Confirmed ✅',
          body: `Your payment of ₣${Number(body.amount).toLocaleString()} was successful.`,
          data: { type: 'payment_success', reference }
        }).catch(() => {});
      }

    } else if (status === "FAILED") {
      // LOG FAILURE PROTOCOL
      const batch = db.batch();
      batch.update(transactionRef, { 
        status: 'FAILED', 
        error: body.message || 'USSD Timeout/Rejection',
        updatedAt: FieldValue.serverTimestamp()
      });
      
      const paymentRef = db.collection('payment_requests').doc(reference);
      const pSnap = await paymentRef.get();
      if (pSnap.exists) {
        batch.update(paymentRef, { status: "FAILED", failureReason: body.message, updatedAt: FieldValue.serverTimestamp() });
      }
      
      await batch.commit();
      console.log(`❌ [MeSomb Webhook] Transaction marked FAILED: ${reference}`);
    }

    // ALWAYS RETURN 200 OK
    return NextResponse.json({ ok: true }, { status: 200 });

  } catch (error: any) {
    console.error("⚠️ [MeSomb Webhook] Processing Failure:", error.message);
    // Return 200 anyway to prevent MeSomb from retrying/disabling
    return NextResponse.json({ ok: true, status: "Internal catch handled" }, { status: 200 });
  }
}
