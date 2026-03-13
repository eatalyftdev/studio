import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {

<<<<<<< HEAD
  // Always respond immediately so MeSomb does not mark webhook as failed
=======
  // Always respond immediately so MeSomb marks webhook as success
>>>>>>> 0581ae8bd09ef01867614f9c2cc7954c8c0ae310
  const okResponse = new NextResponse(
    JSON.stringify({ received: true }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" }
    }
  );

  let rawBody = "";

  try {
    rawBody = await request.text();
  } catch (err) {
<<<<<<< HEAD
    console.error("[MeSomb Webhook] Failed to read body:", err);
    return okResponse;
  }

  // Process webhook asynchronously after responding
  processWebhook(rawBody).catch(err => {
    console.error("[MeSomb Webhook] Async processing error:", err);
=======
    console.error("[MeSomb] Failed reading body:", err);
    return okResponse;
  }

  // Process webhook asynchronously
  processWebhook(rawBody).catch((err) => {
    console.error("[MeSomb] Async webhook error:", err);
>>>>>>> 0581ae8bd09ef01867614f9c2cc7954c8c0ae310
  });

  return okResponse;
}

async function processWebhook(rawBody: string) {
  const db = getDb();
  if (!db || !rawBody) return;

  let event: any;

  try {
    event = JSON.parse(rawBody);
  } catch (err) {
<<<<<<< HEAD
    console.error("[MeSomb Webhook] Invalid JSON:", err);
=======
    console.error("[MeSomb] Invalid JSON payload:", err);
>>>>>>> 0581ae8bd09ef01867614f9c2cc7954c8c0ae310
    return;
  }

  console.log("[MeSomb Webhook] Payload received:", JSON.stringify(event));

  // Mesomb sends either `reference` or `trxID` — support both
  const reference = event.reference || event.trxID || event.transactionRef;

  if (!reference) {
<<<<<<< HEAD
    console.warn("[MeSomb Webhook] Missing transaction reference in payload");
=======
    console.warn("[MeSomb] Missing reference");
>>>>>>> 0581ae8bd09ef01867614f9c2cc7954c8c0ae310
    return;
  }

  try {
    const transactionRef = db.collection("transactions").doc(reference);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) {
      console.warn("[MeSomb Webhook] Transaction not found:", reference);
      return;
    }

    const txData = txSnap.data();

    // Normalize status
    const statusRaw = (event.status || "").toUpperCase();
    let newStatus = "processing";

    if (["SUCCESS", "SUCCESSFUL", "COMPLETED", "PAID"].includes(statusRaw)) {
      newStatus = "success";
    } else if (["FAILED", "FAIL", "ERROR", "CANCELLED", "EXPIRED"].includes(statusRaw)) {
      newStatus = "failed";
    }

    // Idempotency guard — prevent duplicate processing
    if ((txData?.status || "").toLowerCase() === newStatus) {
      console.log("[MeSomb Webhook] Duplicate ignored:", reference, newStatus);
      return;
    }

    await db.runTransaction(async (tx) => {

      // 1. Update main transaction record
      tx.update(transactionRef, {
        status: newStatus,
        gatewayTrxId: event.fin_trx_id || event.pk || null,
        mesombPk: event.pk || null,
        webhookPayload: event,
        updatedAt: FieldValue.serverTimestamp()
      });

      if (newStatus !== "success") return;

      // 2. Wallet top-up
      if (txData?.type === "credit" || txData?.serviceType === "Top-Up") {
        const walletRef = db.collection("wallets").doc(txData.userId);
        tx.set(
          walletRef,
          {
            balance: FieldValue.increment(txData.amount),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      }

<<<<<<< HEAD
      // 3. Payment request — mark mission as paid (Ride, Parcel, Food, Bus, Handyman, Nanny)
=======
      // Payment request / missions
>>>>>>> 0581ae8bd09ef01867614f9c2cc7954c8c0ae310
      const prRef = db.collection("payment_requests").doc(reference);
      const prSnap = await tx.get(prRef);

<<<<<<< HEAD
      if (prData?.missionMetadata) {
        const { type: mType, id: mId } = prData.missionMetadata;

        const collMap: Record<string, string> = {
          Ride:     "rides",
          Parcel:   "parcels",
          Food:     "food_orders",
          Bus:      "bus",
          Handyman: "handyman_jobs",
          Nanny:    "nanny_jobs"
        };

        const missionCollection = collMap[mType] || "missions";
        const missionRef = db.collection(missionCollection).doc(mId);

        tx.update(missionRef, {
          paymentStatus: "paid",
          updatedAt: FieldValue.serverTimestamp()
        });
      }

      // 4. Promo / influencer payout (65/35 split)
      const promoId = prData?.promoId;

      if (promoId) {
        const promoRef = db.collection("promo_codes").doc(promoId);
        const promoSnap = await tx.get(promoRef);
        const promo = promoSnap.exists ? promoSnap.data() : null;

        if (promo?.creatorId && promo.creatorId !== "none" && prData?.discountAmount > 0) {
          const adminCommission = Math.round(prData.discountAmount * 0.35);
          const influencerYield = prData.discountAmount - adminCommission;

          const ADMIN_UID = process.env.ADMIN_UID || "pIjFp8ajD0ZLIE4rCqucJQFMQwZ2";

          // Influencer wallet
          tx.set(
            db.collection("wallets").doc(promo.creatorId),
            { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() },
            { merge: true }
          );

          // Admin wallet
          tx.set(
            db.collection("wallets").doc(ADMIN_UID),
            { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() },
            { merge: true }
          );

          // Influencer revenue stats
          tx.update(
            db.collection("influencers").doc(promo.creatorId),
            {
              revenue: FieldValue.increment(influencerYield),
              balance: FieldValue.increment(influencerYield)
            }
          );
        }
      }

      // 5. Finalize payment request status
      // payment_requests uses uppercase (PENDING/PROCESSING/SUCCESS/FAILED)
      // transactions use lowercase (pending/processing/success/failed)
=======
>>>>>>> 0581ae8bd09ef01867614f9c2cc7954c8c0ae310
      if (prSnap.exists) {

        const prData = prSnap.data();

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

          const missionCollection = collMap[mType] || "missions";

          const missionRef = db.collection(missionCollection).doc(mId);

          tx.update(missionRef, {
            paymentStatus: "paid",
            updatedAt: FieldValue.serverTimestamp()
          });
        }

        // Update payment request status
        tx.update(prRef, {
          status: newStatus === "success" ? "SUCCESS" : newStatus === "failed" ? "FAILED" : "PROCESSING",
          completedAt: FieldValue.serverTimestamp()
        });
      }
    });

    console.log("[MeSomb Webhook] Transaction processed:", reference, "→", newStatus);

<<<<<<< HEAD
  } catch (err) {
    console.error("[MeSomb Webhook] Firestore processing error:", err);
=======
  } catch (error) {
    console.error("[MeSomb] Webhook processing error:", error);
>>>>>>> 0581ae8bd09ef01867614f9c2cc7954c8c0ae310
  }
}
