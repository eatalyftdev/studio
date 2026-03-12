import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import crypto from 'crypto';

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

export async function POST(request: NextRequest) {

  const okResponse = NextResponse.json({ status: "acknowledged" }, { status: 200 });

  let rawBody = "";

  try {
    rawBody = await request.text();
  } catch (err) {
    console.error("[MeSomb] Failed to read body:", err);
    return okResponse;
  }

  // 🔥 Process webhook safely
  processWebhook(rawBody, request.headers).catch(err => {
    console.error("[MeSomb] Webhook async error:", err);
  });

  return okResponse;
}

async function processWebhook(rawBody: string, headers: Headers) {
  const db = getDb();
  if (!db || !rawBody) return;

  try {
    const signatureHeader = headers.get('x-mesomb-signature');

    const configSnap = await db.doc('system/settings/payments/mesomb').get();
    const config = configSnap.data();
    const secret = process.env.MESOMB_WEBHOOK_SECRET || config?.secretKey;

    if (!secret || !signatureHeader) {
      console.warn("[MeSomb] Missing secret or signature header");
      return;
    }

    // 🔐 Verify webhook signature
    const receivedSig = signatureHeader.replace(/^sha256=/i, "");
    const computedSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    // Timing safe comparison
    if (!crypto.timingSafeEqual(Buffer.from(receivedSig), Buffer.from(computedSig))) {
      console.warn("[MeSomb] Invalid webhook signature", { receivedSig, computedSig });
      return;
    }

    // Parse payload
    const event = JSON.parse(rawBody);
    console.log("[MeSomb] Webhook received:", event);

    // 🔑 Flexible reference detection
    const reference = event.pk || event.reference || event.trxId || event.TrxId || event.transaction_id || event.fin_trx_id;
    if (!reference) {
      console.warn("[MeSomb] Missing transaction reference", { event });
      return;
    }

    const transactionRef = db.collection("transactions").doc(reference);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) {
      console.warn("[MeSomb] Transaction not found:", reference);
      return;
    }

    const txData = txSnap.data();

    // 🛑 Prevent duplicate processing
    if (txData?.status === "SUCCESS") {
      console.log("[MeSomb] Transaction already processed:", reference);
      return;
    }

    // Normalize status
    const status = (event.status || "").toUpperCase();
    const successStates = ["SUCCESS", "SUCCESSFUL", "COMPLETED"];
    if (!successStates.includes(status)) {
      console.log("[MeSomb] Payment not successful:", status);
      return;
    }

    await db.runTransaction(async (tx) => {
      const userId = txData.userId;

      const paymentReqRef = db.collection("payment_requests").doc(reference);
      const prSnap = await tx.get(paymentReqRef);
      const prData = prSnap.exists ? prSnap.data() : null;

      const promoId = prData?.promoId;
      const promoRef = promoId ? db.collection("promo_codes").doc(promoId) : null;
      const promoSnap = promoRef ? await tx.get(promoRef) : null;

      // ✅ Update transaction
      tx.update(transactionRef, {
        status: "SUCCESS",
        gatewayTxId: event.fin_trx_id || null,
        processedAt: FieldValue.serverTimestamp()
      });

      // 💰 Wallet Top-Up
      if (txData.type === "credit" || txData.serviceType === "Top-Up") {
        tx.set(
          db.collection("wallets").doc(userId),
          { balance: FieldValue.increment(txData.amount), updatedAt: FieldValue.serverTimestamp() },
          { merge: true }
        );

        tx.update(
          db.collection("users").doc(userId),
          { "wallet.balance": FieldValue.increment(txData.amount) }
        );
      }

      // 🚗 Ride / Parcel / Food payment
      if (prData?.missionMetadata) {
        const { type: mType, id: mId } = prData.missionMetadata;
        const collMap: any = {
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

        // 🎯 Influencer promo payout
        const promo = promoSnap?.data();
        if (promo?.creatorId && promo.creatorId !== "none" && prData?.discountAmount > 0) {
          const adminCommission = Math.round(prData.discountAmount * 0.35);
          const influencerYield = prData.discountAmount - adminCommission;

          tx.update(
            db.collection("influencers").doc(promo.creatorId),
            { revenue: FieldValue.increment(influencerYield), balance: FieldValue.increment(influencerYield) }
          );

          tx.set(
            db.collection("wallets").doc(promo.creatorId),
            { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() },
            { merge: true }
          );

          tx.set(
            db.collection("wallets").doc(ADMIN_UID),
            { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() },
            { merge: true }
          );
        }
      }

      // 🧾 Update payment request
      tx.update(paymentReqRef, {
        status: "SUCCESS",
        completedAt: FieldValue.serverTimestamp()
      });
    });

    console.log("[MeSomb] Payment processed successfully:", reference);

  } catch (error) {
    console.error("[MeSomb] Webhook processing error:", error);
  }
}
