import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { collectPayment } from '@/lib/mesomb-client';
import { withAuth } from '@/lib/api-auth';
import { syncPaymentPending } from '@/lib/payment-sync';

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
 * Why: MeSomb's synchronous response reflects whether the USSD prompt was
 * SENT, not whether the user CONFIRMED payment. The webhook carries the final
 * authoritative status. Relying on the sync response causes double-credits and
 * missed failures.
 * ──────────────────────────────────────────────────────────────────────────────
 */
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
    const protocolFee = Math.ceil(netAmount * 0.02);   // 2% fee
    const totalToCharge = netAmount + protocolFee;

    // ── 3. Persist transaction as PENDING before any external call ───────────
    const transactionRef = db.collection('transactions').doc(paymentRequestId);
    const serviceType: string = paymentData.missionMetadata?.type || 'Wallet';

    await transactionRef.set({
      id: paymentRequestId,
      userId: paymentData.userId,
      amount: netAmount,
      fee: protocolFee,
      totalAmount: totalToCharge,
      type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
      // ALWAYS start as "pending" — only the webhook will set "success"/"failed"
      status: 'pending',
      details: paymentData.details || (paymentData.type === 'TOPUP' ? 'Wallet Top-Up' : 'Service Settlement'),
      serviceType,
      method: service === 'MTN' ? 'MTN Mobile Money' : 'Orange Money',
      phone: rawPhone,
      reference: paymentRequestId,
      transactionDate: Timestamp.now(),
      updatedAt: Timestamp.now(),
    }, { merge: true });

    await paymentRef.update({
      fee: protocolFee,
      totalToCharge,
      reference: paymentRequestId,
      status: 'PROCESSING',
      updatedAt: Timestamp.now(),
    });

    // ── 3b. Mirror PENDING state to Supabase (fire-and-forget) ───────────────
    syncPaymentPending({
      firebaseRef:  paymentRequestId,
      userId:       paymentData.userId,
      serviceType,
      serviceId:    paymentData.missionMetadata?.id ?? null,
      amountXaf:    netAmount,
      provider:     service,
      providerRef:  null,
      initiatedAt:  new Date().toISOString(),
    });

    // ── 4. Dispatch to MeSomb microservice ───────────────────────────────────
    const msResult = await collectPayment({
      phone: rawPhone,
      amount: totalToCharge,
      service: service as 'MTN' | 'ORANGE',
      type: serviceType,
      userId: paymentData.userId,
      mode: 'synchronous',
    });

    // ── 5. Handle microservice DISPATCH result ───────────────────────────────
    //
    // We only check whether the microservice ACCEPTED the call (not whether
    // the end user confirmed). A false here means the request never left our
    // server (network error, gateway blocked, invalid credentials), so it is
    // safe to immediately mark as failed — the user was never charged.
    //
    // If msResult.success === true, it means MeSomb received the request and
    // sent the USSD prompt. We leave status as "processing" and wait for the
    // webhook to determine the final outcome.
    if (!msResult.success) {
      const errorCode = msResult.error || 'MICROSERVICE_ERROR';
      console.error('[EataPay] Microservice dispatch failed:', errorCode);

      const batch = db.batch();
      batch.update(paymentRef, {
        status: 'FAILED',
        failureCode: errorCode,
        updatedAt: Timestamp.now(),
      });
      batch.update(transactionRef, {
        status: 'failed',
        errorCode,
        updatedAt: Timestamp.now(),
      });
      await batch.commit();

      // Return a structured error code — the frontend maps this to a
      // user-friendly message via PAYMENT_ERROR_MESSAGES in payment.ts
      return NextResponse.json(
        { error: errorCode, status: 'failed' },
        { status: 502 }
      );
    }

    // ── 6. Mark transaction as PROCESSING — webhook will finalize ────────────
    const gatewayRef = msResult.reference || msResult.transactionId || paymentRequestId;

    await transactionRef.update({
      status: 'processing',
      gatewayRef,
      updatedAt: Timestamp.now(),
    });

    await paymentRef.update({
      status: 'PROCESSING',
      gatewayRef,
      updatedAt: Timestamp.now(),
    });

    // ── 7. Return "dispatched/processing" to client ──────────────────────────
    // The frontend must POLL or LISTEN (Firestore onSnapshot) for the final
    // status. It will be updated by the webhook when MeSomb confirms outcome.
    return NextResponse.json({
      success: true,
      status: 'processing',
      reference: paymentRequestId,
      gatewayRef,
      message: 'Payment dispatched. Confirm the USSD prompt on your handset.',
    });

  } catch (error) {
    console.error('[EataPay] Unexpected error in initiate:', error);
    return NextResponse.json({ error: 'INTERNAL_ERROR', status: 'failed' }, { status: 500 });
  }
}, {
  rateLimitConfig: { max: 10, windowMs: 60_000 }
});
