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
    await db.runTransaction(async (tx) => {
      const [deliverySnap, transactionSnap] = await Promise.all([
        tx.get(deliveryRef),
        tx.get(transactionRef),
      ]);
      if (deliverySnap.exists) return;

      tx.create(deliveryRef, {
        deliveryId,
        ptn,
        trid,
        timestamp: payload.timestamp ?? null,
        errorCode: payload.errorCode ?? null,
        status,
        normalizedStatus: normalizeMavianceStatus(status),
        receivedAt: FieldValue.serverTimestamp(),
        rawBody,
        processingStatus: transactionSnap.exists ? 'matched' : 'unmatched',
      });

      if (transactionSnap.exists) {
        const transaction = transactionSnap.data() ?? {};
        // Ignore late PENDING callbacks after a final state. Reversals remain
        // visible and must be handled by the transaction/refund workflow.
        const current = String(transaction.status ?? 'pending').toLowerCase();
        const incoming = normalizeMavianceStatus(status);
        if (current === 'pending' || incoming === 'reversed') {
          tx.set(transactionRef, {
            status: incoming,
            ptn,
            lastCallbackDeliveryId: deliveryId,
            lastCallbackAt: FieldValue.serverTimestamp(),
            errorCode: payload.errorCode ?? null,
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
