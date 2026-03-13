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
      console.warn("[MeSomb] Missing webhook secret or signature");
      return;
    }

    // Verify signature
    const receivedSig = signatureHeader.replace(/^sha256=/i, "");
    const computedSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    if (!crypto.timingSafeEqual(Buffer.from(receivedSig), Buffer.from(computedSig))) {
      console.warn("[MeSomb] Invalid webhook signature");
      return;
    }

    const event = JSON.parse(rawBody);

    console.log("[MeSomb] Webhook payload:", event);

    // 🔑 ONLY use reference (your trx_id)
    const reference =
      event.reference ||
      event.trxId ||
      event.TrxId ||
      event.transaction_id;

    if (!reference) {
      console.warn("[MeSomb] No transaction reference found");
      return;
    }

    const transactionRef = db.collection("transactions").doc(reference);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) {
      console.warn("[MeSomb] Transaction not found:", reference);
      return;
    }

    const txData = txSnap.data();

    const statusRaw = (event.status || "").toUpperCase();

    let newStatus = "processing";

    if (["SUCCESS", "SUCCESSFUL", "COMPLETED", "PAID"].includes(statusRaw)) {
      newStatus = "SUCCESS";
    }

    if (["FAILED", "FAIL", "CANCELLED", "EXPIRED", "ERROR"].includes(statusRaw)) {
      newStatus = "FAILED";
    }

    if (["PENDING", "PROCESSING"].includes(statusRaw)) {
      newStatus = "processing";
    }

    // Prevent duplicate processing
    if ((txData?.status || "").toUpperCase() === newStatus) {
      console.log("[MeSomb] Duplicate webhook ignored:", reference);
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

      // Update transaction
      tx.update(transactionRef, {
        status: newStatus,
        mesombPk: event.pk || null,
        gatewayTxId: event.fin_trx_id || null,
        processedAt: FieldValue.serverTimestamp()
      });

      // Stop if payment failed
      if (newStatus !== "SUCCESS") {

        tx.update(paymentReqRef, {
          status: "FAILED",
          updatedAt: FieldValue.serverTimestamp()
        });

        return;
      }

      // Wallet top-up
      if (txData.type === "credit" || txData.serviceType === "Top-Up") {

        tx.set(
          db.collection("wallets").doc(userId),
          {
            balance: FieldValue.increment(txData.amount),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );

        tx.update(
          db.collection("users").doc(userId),
          {
            "wallet.balance": FieldValue.increment(txData.amount)
          }
        );
      }

      // Ride / Parcel / Food mission payments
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

        // Influencer payout
        const promo = promoSnap?.data();

        if (promo?.creatorId && promo.creatorId !== "none" && prData?.discountAmount > 0) {

          const adminCommission = Math.round(prData.discountAmount * 0.35);
          const influencerYield = prData.discountAmount - adminCommission;

          tx.update(
            db.collection("influencers").doc(promo.creatorId),
            {
              revenue: FieldValue.increment(influencerYield),
              balance: FieldValue.increment(influencerYield)
            }
          );

          tx.set(
            db.collection("wallets").doc(promo.creatorId),
            {
              balance: FieldValue.increment(influencerYield),
              updatedAt: FieldValue.serverTimestamp()
            },
            { merge: true }
          );

          tx.set(
            db.collection("wallets").doc(ADMIN_UID),
            {
              balance: FieldValue.increment(adminCommission),
              updatedAt: FieldValue.serverTimestamp()
            },
            { merge: true }
          );
        }
      }

      tx.update(paymentReqRef, {
        status: "SUCCESS",
        completedAt: FieldValue.serverTimestamp()
      });

    });

    console.log("[MeSomb] Transaction processed:", reference);

  } catch (error) {

    console.error("[MeSomb] Webhook processing error:", error);

  }
}