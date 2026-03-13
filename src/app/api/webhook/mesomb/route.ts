import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  // Immediate acknowledgment to MeSomb
  const okResponse = NextResponse.json({ status: "acknowledged" }, { status: 200 });

  let rawBody = "";
  try {
    rawBody = await request.text();
  } catch (err) {
    console.error("[MeSomb] Failed to read body:", err);
    return okResponse;
  }

  processWebhook(rawBody).catch(err => {
    console.error("[MeSomb] Async webhook error:", err);
  });

  return okResponse;
}

async function processWebhook(rawBody: string) {
  const db = getDb();
  if (!db || !rawBody) return;

  try {
    const event = JSON.parse(rawBody);
    console.log("[MeSomb] Webhook payload:", event);

    const reference = event.reference;
    if (!reference) {
      console.warn("[MeSomb] Missing transaction reference");
      return;
    }

    const transactionRef = db.collection("transactions").doc(reference);
    const txSnap = await transactionRef.get();
    if (!txSnap.exists) {
      console.warn("[MeSomb] Transaction not found:", reference);
      return;
    }

    const txData = txSnap.data();

    // Normalize status
    const statusRaw = (event.status || "").toUpperCase();
    let newStatus = "processing";
    if (["SUCCESS", "SUCCESSFUL", "COMPLETED", "PAID"].includes(statusRaw)) {
      newStatus = "SUCCESS";
    }
    if (["FAILED", "FAIL", "ERROR", "CANCELLED", "EXPIRED"].includes(statusRaw)) {
      newStatus = "FAILED";
    }

    // Prevent duplicate processing
    if ((txData?.status || "").toUpperCase() === newStatus) {
      console.log("[MeSomb] Duplicate webhook ignored:", reference);
      return;
    }

    // Run Firestore transaction for safety
    await db.runTransaction(async (tx) => {

      // Update main transaction
      tx.update(transactionRef, {
        status: newStatus,
        gatewayTrxId: event.fin_trx_id || null,
        mesombPk: event.pk || null,
        updatedAt: FieldValue.serverTimestamp()
      });

      // Wallet top-up
      if ((txData.type === "credit") || (txData.serviceType === "Top-Up")) {
        const walletRef = db.collection("wallets").doc(txData.userId);
        tx.set(
          walletRef,
          { balance: FieldValue.increment(txData.amount), updatedAt: FieldValue.serverTimestamp() },
          { merge: true }
        );
      }

      // Payment request (missions: Ride, Parcel, Food, Bus, Handyman, Nanny)
      const prRef = db.collection("payment_requests").doc(reference);
      const prSnap = await tx.get(prRef);
      const prData = prSnap.exists ? prSnap.data() : null;

      if (prData?.missionMetadata) {
        const { type: mType, id: mId } = prData.missionMetadata;
        const collMap: Record<string, string> = {
          Ride: "rides",
          Parcel: "parcels",
          Food: "food_orders",
          Bus: "bus",
          Handyman: "handyman_jobs",
          Nanny: "nanny_jobs"
        };
        const missionRef = db.collection(collMap[mType] || "missions").doc(mId);

        tx.update(missionRef, {
          paymentStatus: "paid",
          updatedAt: FieldValue.serverTimestamp()
        });
      }

      // Promo / influencer payout
      const promoId = prData?.promoId;
      if (promoId) {
        const promoRef = db.collection("promo_codes").doc(promoId);
        const promoSnap = await tx.get(promoRef);
        const promo = promoSnap.exists ? promoSnap.data() : null;

        if (promo?.creatorId && promo.creatorId !== "none" && prData?.discountAmount > 0) {
          const adminCommission = Math.round(prData.discountAmount * 0.35);
          const influencerYield = prData.discountAmount - adminCommission;

          // Update influencer wallet
          tx.set(
            db.collection("wallets").doc(promo.creatorId),
            { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() },
            { merge: true }
          );

          // Update admin wallet
          const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';
          tx.set(
            db.collection("wallets").doc(ADMIN_UID),
            { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() },
            { merge: true }
          );

          // Update influencer revenue
          tx.update(
            db.collection("influencers").doc(promo.creatorId),
            { revenue: FieldValue.increment(influencerYield), balance: FieldValue.increment(influencerYield) }
          );
        }
      }

      // Update payment request status
      if (prSnap.exists) {
        tx.update(prRef, {
          status: newStatus,
          completedAt: FieldValue.serverTimestamp()
        });
      }

    }); // end runTransaction

    console.log("[MeSomb] Transaction processed successfully:", reference, newStatus);

  } catch (error) {
    console.error("[MeSomb] Webhook processing error:", error);
  }
}