import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import {
  normalizeMavianceStatus,
  verifyMavianceWebhookSignature,
} from '@/lib/maviance/client';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function safeDocId(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Maviance callback inbox. The callback is authenticated over the exact raw
 * body, deduplicated by X-Delivery, and durably recorded before returning 2xx.
 * Payment fulfilment is handled by the transaction orchestrator, never by
 * trusting this public callback alone without a matching pending transaction.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const rawBody = await request.text();
  const signature = request.headers.get('x-signature');
  if (!verifyMavianceWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'INVALID_MAVIANCE_SIGNATURE' }, { status: 401 });
  }

  const ptn = request.headers.get('x-ptn')?.trim() ?? '';
  const deliveryId = request.headers.get('x-delivery')?.trim() ?? '';
  if (!ptn || !deliveryId || deliveryId.length > 80) {
    return NextResponse.json({ error: 'INVALID_MAVIANCE_CALLBACK_HEADERS' }, { status: 400 });
  }

  let payload: {
    timestamp?: string;
    trid?: string;
    errorCode?: string;
    status?: string;
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'INVALID_MAVIANCE_CALLBACK_BODY' }, { status: 400 });
  }

  const trid = String(payload.trid ?? '').trim();
  const status = String(payload.status ?? '').toUpperCase();
  if (!trid || trid.length > 180 || !['SUCCESS', 'ERRORED', 'REVERSED', 'PENDING'].includes(status)) {
    return NextResponse.json({ error: 'INVALID_MAVIANCE_CALLBACK_DATA' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'FIRESTORE_UNAVAILABLE' }, { status: 503 });

  const deliveryRef = db.collection('maviance_webhook_events').doc(safeDocId(deliveryId));
  const transactionRef = db.collection('maviance_transactions').doc(safeDocId(trid));

  try {
    const transactionOutside = await transactionRef.get();
    const transactionData = transactionOutside.data() ?? {};
    const paymentRequestId = String(transactionData.paymentRequestId ?? '').trim();
    const paymentRequestRef = paymentRequestId
      ? db.collection('payment_requests').doc(paymentRequestId)
      : null;
    const paymentRef = db.collection('payments').doc(trid);

    await db.runTransaction(async (tx) => {
      const [deliverySnap, transactionSnap, paymentRequestSnap, paymentSnap] = await Promise.all([
        tx.get(deliveryRef),
        tx.get(transactionRef),
        paymentRequestRef ? tx.get(paymentRequestRef) : Promise.resolve(null),
        tx.get(paymentRef),
      ]);
      if (deliverySnap.exists) return;

      const transaction = transactionSnap.data() ?? {};
      const incoming = normalizeMavianceStatus(status);
      const current = String(transaction.status ?? 'pending').toLowerCase();
      const canAdvance = transactionSnap.exists && (current === 'pending' || incoming === 'reversed');

      tx.create(deliveryRef, {
        deliveryId,
        ptn,
        trid,
        timestamp: payload.timestamp ?? null,
        errorCode: payload.errorCode ?? null,
        status,
        normalizedStatus: incoming,
        receivedAt: FieldValue.serverTimestamp(),
        rawBody,
        processingStatus: transactionSnap.exists ? 'matched' : 'unmatched',
      });

      if (canAdvance) {
        tx.set(transactionRef, {
          status: incoming,
          ptn,
          lastCallbackDeliveryId: deliveryId,
          lastCallbackAt: FieldValue.serverTimestamp(),
          errorCode: payload.errorCode ?? null,
        }, { merge: true });

        const paymentState = incoming === 'success'
          ? 'SUCCESS'
          : incoming === 'reversed'
            ? 'REVERSED'
            : incoming === 'failed'
              ? 'FAILED'
              : 'PENDING';
        const paymentDetails = {
          userId: transaction.userId ?? null,
          amount: transaction.amount ?? null,
          currency: transaction.currency ?? 'XAF',
          status: paymentState,
          provider: 'MAVIANCE',
          providerReference: trid,
          ptn,
          paymentRequestId: paymentRequestId || null,
          serviceType: transaction.serviceType ?? null,
          missionId: transaction.missionId ?? null,
          errorCode: payload.errorCode ?? null,
          updatedAt: FieldValue.serverTimestamp(),
        };
        tx.set(paymentRef, paymentDetails, { merge: true });
        if (paymentRequestRef && paymentRequestSnap?.exists) {
          tx.set(paymentRequestRef, {
            status: paymentState,
            paymentStatus: paymentState,
            provider: 'MAVIANCE',
            trxID: trid,
            ptn,
            errorCode: payload.errorCode ?? null,
            updatedAt: FieldValue.serverTimestamp(),
          }, { merge: true });
        }
      }
    });

    return NextResponse.json({ success: true }, { status: 200 });
  } catch {
    // Non-2xx causes Maviance to retry the at-least-once delivery.
    return NextResponse.json({ error: 'MAVIANCE_CALLBACK_PERSIST_FAILED' }, { status: 503 });
  }
}
