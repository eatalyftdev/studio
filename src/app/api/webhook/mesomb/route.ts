import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {

  // Always respond immediately so MeSomb marks webhook as success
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
    console.error("[MeSomb] Failed reading body:", err);
    return okResponse;
  }

  // Process webhook asynchronously
  processWebhook(rawBody).catch((err) => {
    console.error("[MeSomb] Async webhook error:", err);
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
    console.error("[MeSomb] Invalid JSON payload:", err);
    return;
  }

  console.log("[MeSomb] Webhook payload:", event);

  const reference = event.reference;

  if (!reference) {
    console.warn("[MeSomb] Missing reference");
    return;
  }

  try {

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
      newStatus = "success";
    }

    if (["FAILED", "FAIL", "ERROR", "CANCELLED", "EXPIRED"].includes(statusRaw)) {
      newStatus = "failed";
    }

    // Prevent duplicate processing
    if ((txData?.status || "").toLowerCase() === newStatus) {
      console.log("[MeSomb] Duplicate webhook ignored:", reference);
      return;
    }

    await db.runTransaction(async (tx) => {

      // Update main transaction
      tx.update(transactionRef, {
        status: newStatus,
        gatewayTrxId: event.fin_trx_id || null,
        mesombPk: event.pk || null,
        updatedAt: FieldValue.serverTimestamp()
      });

      // Wallet top-up
      if (
        newStatus === "success" &&
        (txData?.type === "credit" || txData?.serviceType === "Top-Up")
      ) {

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

      // Payment request / missions
      const prRef = db.collection("payment_requests").doc(reference);
      const prSnap = await tx.get(prRef);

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
          status: newStatus,
          completedAt: FieldValue.serverTimestamp()
        });
      }

    });

    console.log("[MeSomb] Transaction processed:", reference, newStatus);

  } catch (error) {
    console.error("[MeSomb] Webhook processing error:", error);
  }
}
