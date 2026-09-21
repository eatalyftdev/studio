import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { collectPayment } from '@/lib/mesomb-client';
import { withAuth } from '@/lib/api-auth';
import { syncPaymentPending } from '@/lib/payment-sync';
import { KycGateError, gateResponse, requireKycTier } from '@/lib/kyc/gating';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Payment Initiation Node — EataPay
 *
 * ARCHITECTURE CONTRACT (do not break):
 * ──────────────────────────────────────────────────────────────────────────────
 * 1. This route creates a `transactions` record as "pending" BEFORE calling
 *    the microservice.
 * 2. It then dispatches the collection request to the MeSomb microservice.
 * 3. If the microservice call itself fails (network error, Cloudflare block,
 *    HTTP 5xx), we immediately mark the transaction as "failed" and return 502.
 * 4. If the microservice ACCEPTS the request (dispatched), we mark the
 *    transaction as "processing" and return { status: "processing" } to the client.
 *    We do NOT determine success/failure from the sync response.
 * 5. The MeSomb WEBHOOK (/api/webhook/mesomb) is the ONLY place that:
 *    - Marks a transaction as "success" or "failed"
 *    - Credits the user's wallet
 *    - Activates missions
 *    - Sends notifications
 *
 * trxID contract:
 *    All trxIDs are prefixed for microservice reconciliation:
 *      EATALYFT-RIDE-<id>    EATALYFT-FOOD-<id>   EATALYFT-PARCEL-<id>
 *      EATALYFT-BUS-<id>     EATALYFT-HOTEL-<id>  EATALYFT-WALLET-<uid>-<ts>
 *    The trxID becomes the `reference` field in ALL webhook events.
 *    The `transactions` Firestore doc uses trxID as its document ID.
 * ──────────────────────────────────────────────────────────────────────────────
 */

/** Maps serviceType to the trxID prefix segment */
const TRX_PREFIX_MAP: Record<string, string> = {
  Ride:      'RIDE',
  ride:      'RIDE',
  Food:      'FOOD',
  food:      'FOOD',
  Parcel:    'PARCEL',
  parcel:    'PARCEL',
  Bus:       'BUS',
  bus:       'BUS',
  Hotel:     'HOTEL',
  hotel:     'HOTEL',
  Wallet:    'WALLET',
  wallet:    'WALLET',
  'Top-Up':  'WALLET',
  topup:     'WALLET',
  TOPUP:     'WALLET',
  Handyman:  'WALLET',
  Nanny:     'WALLET',
  Logistics: 'WALLET',
  SERVICE:   'WALLET',
};

function buildTrxID(serviceType: string, missionId: string | undefined, userId: string): string {
  const segment = TRX_PREFIX_MAP[serviceType] || 'WALLET';
  if (missionId) {
    return `EATALYFT-${segment}-${missionId}`;
  }
  return `EATALYFT-${segment}-${userId}-${Date.now()}`;
}

export const POST = withAuth(async (request: NextRequest, decoded) => {
  const callerUid = decoded.uid;

  try {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON format.' }, { status: 400 });
    }

    const { paymentRequestId, phoneNumber, service } = body;

    if (!paymentRequestId || !phoneNumber || !service) {
      return NextResponse.json(
        { error: 'Missing required parameters (paymentRequestId, phoneNumber, service).' },
        { status: 400 }
      );
    }

    const rawPhone = String(phoneNumber).replace(/\D/g, '');
    if (rawPhone.length < 9) {
      return NextResponse.json({ error: 'INVALID_PHONE' }, { status: 400 });
    }

    const db = getDb();

    // ── 1. Load payment manifest ─────────────────────────────────────────────
    const paymentRef = db.collection('payment_requests').doc(paymentRequestId);
    const pSnap = await paymentRef.get();

    if (!pSnap.exists) {
      return NextResponse.json({ error: 'Payment manifest not found.' }, { status: 404 });
    }

    const paymentData = pSnap.data()!;

    if (paymentData.userId !== callerUid) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    // Idempotency: don't re-process a completed payment
    if (paymentData.status === 'SUCCESS') {
      return NextResponse.json(
        { error: 'DUPLICATE_PAYMENT', status: 'success' },
        { status: 409 }
      );
    }

    // ── 2. Calculate amounts ─────────────────────────────────────────────────
    const netAmount = Number(paymentData.amount || 0);
    const protocolFee = Math.ceil(netAmount * 0.02);   // 2% protocol fee
    const totalToCharge = netAmount + protocolFee;

    // ── 2b. KYC gate (inbound top-up: tier + single-max; no spend burn) ──────
    try {
      await requireKycTier({ uid: callerUid, service: 'topup', amountMinor: Math.round(totalToCharge), currency: 'XAF', direction: 'in' });
    } catch (err: unknown) {
      if (err instanceof KycGateError) return gateResponse(err);
      throw err;
    }

    // ── 3. Build prefixed trxID for microservice reconciliation ──────────────
    const serviceType: string = paymentData.missionMetadata?.type || paymentData.type || 'Wallet';
    const missionId: string | undefined = paymentData.missionMetadata?.id;
    const trxID = buildTrxID(serviceType, missionId, paymentData.userId);

    // ── 4. Fetch customer info for MeSomb (best-effort) ──────────────────────
    let customer: { firstName?: string; lastName?: string; email?: string } = {};
    try {
      const riderSnap = await db.collection('riders').doc(callerUid).get();
      if (riderSnap.exists) {
        const rd = riderSnap.data()!;
        customer = {
          firstName: rd.firstName || rd.first_name || undefined,
          lastName:  rd.lastName  || rd.last_name  || undefined,
          email:     rd.email                       || undefined,
        };
      }
    } catch {
      // non-fatal — customer info is optional in the contract
    }

    // ── 5. Persist transaction as PENDING before any external call ───────────
    //    Doc key = trxID (the prefixed reference). This lets the webhook
    //    handler look it up directly via `transactions.doc(reference)`.
    const transactionRef = db.collection('transactions').doc(trxID);
    const userTransactionRef = db.collection('users').doc(paymentData.userId).collection('transactions').doc(trxID);

    await transactionRef.set({
      id:               trxID,
      paymentRequestId, // reverse-lookup key for payment_requests doc
      userId:           paymentData.userId,
      amount:           netAmount,
      fee:              protocolFee,
      totalAmount:      totalToCharge,
      type:             paymentData.type === 'TOPUP' ? 'credit' : 'payment',
      status:           'pending',
      details:          paymentData.details || (paymentData.type === 'TOPUP' ? 'Wallet Top-Up' : 'Service Settlement'),
      serviceType,
      method:           service === 'MTN' ? 'MTN Mobile Money' : 'Orange Money',
      phone:            rawPhone,
      reference:        trxID,
      transactionDate:  Timestamp.now(),
      updatedAt:        Timestamp.now(),
    }, { merge: true });
    await userTransactionRef.set({
      id: trxID,
      paymentRequestId,
      userId: paymentData.userId,
      amount: netAmount,
      fee: protocolFee,
      totalAmount: totalToCharge,
      type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
      status: 'pending',
      details: paymentData.details || (paymentData.type === 'TOPUP' ? 'Wallet Top-Up' : 'Service Settlement'),
      serviceType,
      method: service === 'MTN' ? 'MTN Mobile Money' : 'Orange Money',
      reference: trxID,
      transactionDate: Timestamp.now(),
      updatedAt: Timestamp.now(),
    }, { merge: true });

    await paymentRef.update({
      fee:          protocolFee,
      totalToCharge,
      trxID,
      reference:    trxID,
      status:       'PROCESSING',
      updatedAt:    Timestamp.now(),
    });

    // ── 5b. Mirror PENDING state to Supabase (fire-and-forget) ───────────────
    syncPaymentPending({
      firebaseRef:  trxID,
      userId:       paymentData.userId,
      serviceType,
      serviceId:    missionId ?? null,
      amountXaf:    netAmount,
      provider:     service,
      providerRef:  null,
      initiatedAt:  new Date().toISOString(),
    });

    // ── 6. Dispatch to MeSomb microservice ───────────────────────────────────
    const msResult = await collectPayment({
      phone:    rawPhone,
      amount:   totalToCharge,
      service:  service as 'MTN' | 'ORANGE',
      type:     serviceType,
      userId:   paymentData.userId,
      trxID,
      mode:     'asynchronous',
      customer: Object.keys(customer).length > 0 ? customer : undefined,
    });

    // ── 7. Handle microservice DISPATCH result ───────────────────────────────
    if (!msResult.success) {
      const errorCode = msResult.error || 'MICROSERVICE_ERROR';
      console.error('[EataPay] Microservice dispatch failed:', errorCode);

      const batch = db.batch();
      batch.update(paymentRef, {
        status:      'FAILED',
        failureCode: errorCode,
        updatedAt:   Timestamp.now(),
      });
      batch.update(transactionRef, {
        status:    'failed',
        errorCode,
        updatedAt: Timestamp.now(),
      });
      batch.update(userTransactionRef, {
        status: 'failed',
        errorCode,
        updatedAt: Timestamp.now(),
      });
      await batch.commit();

      const retryableGatewayErrors = new Set(['GATEWAY_BLOCKED', 'NETWORK_ERROR', 'TIMEOUT', 'MALFORMED_RESPONSE', 'HTTP_502', 'HTTP_503', 'HTTP_504']);
      const retryable = retryableGatewayErrors.has(errorCode);
      const message = errorCode === 'GATEWAY_BLOCKED'
        ? 'The payment gateway is temporarily unavailable. No payment was completed. Please wait a few minutes and try again, or use another payment method.'
        : retryable
          ? 'The payment service is temporarily unavailable. No payment was completed. Please try again shortly.'
          : 'Payment could not be processed. Please verify your details and try again.';
      return NextResponse.json(
        { error: errorCode, reason: errorCode, status: 'failed', message, retryable },
        { status: retryable ? 503 : 502 }
      );
    }

    // ── 8. Mark transaction as PROCESSING — webhook will finalize ─────────────
    const gatewayRef = msResult.reference || msResult.transactionId || trxID;

    const batch = db.batch();
    batch.update(transactionRef, {
      status:     'processing',
      gatewayRef,
      paymentId:  msResult.paymentId || null,
      updatedAt:  Timestamp.now(),
    });
    batch.update(userTransactionRef, {
      status: 'processing',
      gatewayRef,
      paymentId: msResult.paymentId || null,
      updatedAt: Timestamp.now(),
    });
    batch.update(paymentRef, {
      status:     'PROCESSING',
      gatewayRef,
      paymentId:  msResult.paymentId || null,
      updatedAt:  Timestamp.now(),
    });
    await batch.commit();

    // ── 9. Return "dispatched/processing" + trxID to client ──────────────────
    // Client must listen on Firestore `payments/{trxID}` (microservice writes
    // here on webhook receipt) or fall back to `payment_requests/{id}`.
    return NextResponse.json({
      success:     true,
      status:      'processing',
      trxID,
      reference:   trxID,
      paymentId:   msResult.paymentId || null,
      gatewayRef,
      message:     'Payment dispatched. Confirm the USSD prompt on your handset.',
    });

  } catch (error) {
    console.error('[EataPay] Unexpected error in initiate:', error);
    return NextResponse.json({ error: 'INTERNAL_ERROR', status: 'failed' }, { status: 500 });
  }
}, {
  rateLimitConfig: { max: 10, windowMs: 60_000 }
});
