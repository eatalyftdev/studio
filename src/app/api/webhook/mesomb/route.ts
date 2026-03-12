import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { sendNotification } from '@/ai/flows/send-notification-flow';
import crypto from 'crypto';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

export async function POST(request: NextRequest) {
  const db = getDb();
  const okResponse = NextResponse.json({ status: "acknowledged" }, { status: 200 });

  if (!db) return okResponse;

  try {
    const rawBody = await request.text();
    if (!rawBody) return okResponse;

    const signatureHeader = request.headers.get('x-mesomb-signature');
    const configSnap = await db.doc('system/settings/payments/mesomb').get();
    const config = configSnap.data();
    const secret = process.env.MESOMB_WEBHOOK_SECRET || config?.secretKey;

    if (secret && signatureHeader) {
  const computed = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const signature = signatureHeader.replace("sha256=", "");

  if (computed !== signature) {
    console.warn("Invalid MeSomb signature");
    return okResponse;
  }
}

    const event = JSON.parse(rawBody);
    const reference =
  event.reference ||
  event.trxID ||
  event.trxId ||
  event.pk;
    if (!reference) return okResponse;

    const transactionRef = db.collection('transactions').doc(reference);
    const txSnap = await transactionRef.get();
    if (!txSnap.exists || txSnap.data()?.status === 'SUCCESS') return okResponse;

    const txData = txSnap.data()!;
    if (!txSnap.exists) {
  console.warn("Transaction not found for reference:", reference);
  return okResponse;
}

    const successStates = ["SUCCESS", "SUCCESSFUL", "COMPLETED"];

if (successStates.includes(event.status)) {
        await db.runTransaction(async (tx) => {
            const userId = txData.userId;
            const paymentReqRef = db.collection('payment_requests').doc(reference);
            
            // --- ATOMIC READS ---
            const prSnap = await tx.get(paymentReqRef);
            const prData = prSnap.exists() ? prSnap.data() : null;
            const promoId = prData?.promoId;
            const promoRef = promoId ? db.collection('promo_codes').doc(promoId) : null;
            const promoSnap = promoRef ? await tx.get(promoRef) : null;

            // --- ATOMIC WRITES ---
            tx.update(transactionRef, { status: 'SUCCESS', gatewayTxId: event.fin_trx_id || null, processedAt: FieldValue.serverTimestamp() });

            if (txData.type === 'credit' || txData.serviceType === 'Top-Up') {
                tx.set(db.collection('wallets').doc(userId), { balance: FieldValue.increment(txData.amount), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                tx.update(db.collection('users').doc(userId), { 'wallet.balance': FieldValue.increment(txData.amount) });
            }

            if (prData?.missionMetadata) {
                const { type: mType, id: mId } = prData.missionMetadata;
                const collMap: any = { 'Ride': 'rides', 'Parcel': 'parcels', 'Food': 'food_orders', 'Bus': 'bus', 'Handyman': 'handyman_jobs', 'Nanny': 'nanny_jobs' };
                tx.update(db.collection(collMap[mType] || 'missions').doc(mId), { paymentStatus: 'paid', updatedAt: FieldValue.serverTimestamp() });

                const promo = promoSnap?.data();
                if (promo?.creatorId && promo.creatorId !== 'none' && prData?.discountAmount > 0) {
                    const adminCommission = Math.round(prData.discountAmount * 0.35);
                    const influencerYield = prData.discountAmount - adminCommission;
                    tx.update(db.collection('influencers').doc(promo.creatorId), { revenue: FieldValue.increment(influencerYield), balance: FieldValue.increment(influencerYield) });
                    tx.set(db.collection('wallets').doc(promo.creatorId), { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                    tx.set(db.collection('wallets').doc(ADMIN_UID), { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
                }
            }
            tx.update(paymentReqRef, { status: "SUCCESS", completedAt: FieldValue.serverTimestamp() });
        });
    }

    return okResponse;
  } catch (error: any) {
  console.error("Webhook error:", error);
  return okResponse;
}
}
