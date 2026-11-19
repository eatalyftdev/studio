import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import {
  fapshiSupportsMethod,
  mesombSupportsMethod,
} from '@/lib/payments/providers/registry';
import { initiateWithFallback } from '@/lib/payments/router';
import { buildPaymentReference, deriveAttemptKey, serviceTypeCode } from '@/lib/payments/reference';
import { protocolFeeFor, totalFor } from '@/lib/payments/fees';
import { withAuth } from '@/lib/api-auth';
import { syncPaymentPending } from '@/lib/payment-sync';
import { KycGateError, gateResponse, requireKycTier } from '@/lib/kyc/gating';
import { logServerError } from '@/lib/error-logger';

/** Structured error logger — PII-free, adds operation + errorCode context. */
function paymentError(operation: string, code: string, context: Record<string, unknown> = {}): never {
  const enriched = {
    operation,
    errorCode: code,
    timestamp: new Date().toISOString(),
    ...context,
  };
  // eslint-disable-next-line no-console
  console.error('[Payments] ' + operation + ' error:', enriched);
  throw new Error(JSON.stringify({ operation, errorCode: code, ...context }));
}

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Payment Initiation Node — Fapshi (primary) / Notch Pay (drain).
 *
 * ARCHITECTURE CONTRACT (do not break):
 * ──────────────────────────────────────────────────────────────────────────────
 * 1. This route creates a `transactions` record as "pending" BEFORE dispatch.
 * 2. Gateway routing (see payments/router.ts → initiateWithFallback):
 *      • Order comes from the DB `payment_providers` table (priority 1 =
 *        Fapshi primary, 2 = Notch Pay drain), env-key fallback when the
 *        DB is unreachable. Unknown channels → 400 UNSUPPORTED_METHOD.
 *      • Runtime fallback on disabled/missing-keys/health/circuit-open/
 *        timeout/5xx/network error — all under the SAME trxID (no double
 *        charge). Unknown outcomes are verified with the first provider
 *        before falling back. Every try is logged to `payment_attempts`.
 * 3. Dispatch failure → mark "failed", return 502/503. Dispatch accept →
 *    mark "processing", return { status: "processing" }. Never credit here.
 * 4. The provider WEBHOOK (/api/payments/webhooks/fapshi/collections,
 *    /api/payments/webhooks/fapshi/disbursements) is the ONLY place that
 *    marks success/failed, credits wallets, activates missions.
 *
 * Fapshi supports MTN / Orange Mobile Money only. No card payments.
 *
 * Reference contract (payments/reference.ts):
 *    EATALYFT-<SERVICE_TYPE>[-<AGENCY_SLUG>][-<BRANCH_SLUG>]-<UNIQUE_ID>
 *    e.g. EATALYFT-BUS-TRANSAMCAM-DOUALA-987654
 * ──────────────────────────────────────────────────────────────────────────────
 */

export const POST = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const callerUid = decoded.uid;
  // Hoisted so the catch block can replay the in-flight reference on a
  // transaction-doc collision (block-scoped consts inside try are invisible
  // to catch).
  let replayRef: string | null = null;

  try {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON format.' }, { status: 400 });
    }

    const {
      paymentRequestId,
      phoneNumber,
      service,
      method,
      agencyId: bodyAgencyId,
      agencySlug: bodyAgencySlug,
      branchId: bodyBranchId,
      branchSlug: bodyBranchSlug,
      attemptKey: bodyAttemptKey,
      attemptNumber: bodyAttemptNumber,
    } = body;
    const rawService = String(service || method || 'MTN');

    if (!paymentRequestId || !rawService) {
      return NextResponse.json(
        { error: 'Missing required parameters (paymentRequestId, service).' },
        { status: 400 }
      );
    }

    // Faphi supports MTN / Orange Mobile Money only. No cards, no wallet-hosted checkout.
    const s = rawService.toUpperCase().trim();
    if (s !== 'MTN' && s !== 'ORANGE' && s !== 'CM.MTN' && s !== 'CM.ORANGE' && s !== 'MOBILE' && s !== 'MOMO') {
      return NextResponse.json({ error: 'UNSUPPORTED_METHOD' }, { status: 400 });
    }

    const rawPhone = phoneNumber ? String(phoneNumber).replace(/\D/g, '') : '';
    // All Faphi payments go through Direct Pay (phone prompt) — handset required.
    if (rawPhone.length < 9) {
      return NextResponse.json({ error: 'INVALID_PHONE' }, { status: 400 });
    }

    // Idempotency seed: client-supplied per-attempt key wins, otherwise
    // derived deterministically from user + order + attempt number
    // (never a timestamp, never per session).
    const attemptKey = deriveAttemptKey({
      uid: callerUid,
      paymentRequestId: String(paymentRequestId),
      attemptNumber: bodyAttemptNumber,
      attemptKey: bodyAttemptKey,
    });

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

    // ── 2. Calculate amounts (single rule: src/lib/payments/fees.ts) ─────────
    const netAmount = Math.max(0, Math.floor(Number(paymentData.amount || 0)));
    const protocolFee = protocolFeeFor(netAmount);
    const totalToCharge = totalFor(netAmount);

    // ── 2b. KYC gate (inbound top-up: tier + single-max; no spend burn) ──────
    try {
      await requireKycTier({ uid: callerUid, service: 'topup', amountMinor: Math.round(totalToCharge), currency: 'XAF', direction: 'in' });
    } catch (err: unknown) {
      if (err instanceof KycGateError) return gateResponse(err);
      paymentError('kyc-gate', 'kyc_failed', { uid: callerUid, error: (err as Error).message });
    }

    // ── 3. Multi-service context + unified reference ─────────────────────────
    //    Reference: EATALYFT-<SERVICE>[-<AGENCY>][-<BRANCH>]-<UNIQUE_ID>
    const serviceType: string = paymentData.missionMetadata?.type || paymentData.type || 'Wallet';
    const missionId: string | undefined = paymentData.missionMetadata?.id;

    // Agency/branch context: explicit request body wins, then the manifest,
    // then any nested mission metadata (multi-service reference spec).
    const agencyId: string | null =
      bodyAgencyId ?? paymentData.agencyId ?? paymentData.missionMetadata?.agencyId ?? null;
    const agencySlug: string | null =
      bodyAgencySlug ?? paymentData.agencySlug ?? paymentData.missionMetadata?.agencySlug ?? null;
    const branchId: string | null =
      bodyBranchId ?? paymentData.branchId ?? paymentData.missionMetadata?.branchId ?? null;
    const branchSlug: string | null =
      bodyBranchSlug ?? paymentData.branchSlug ?? paymentData.missionMetadata?.branchSlug ?? null;

    const serviceCode = serviceTypeCode(serviceType);
    // The attempt discriminator is ALWAYS part of the unique id: the same
    // attempt replays to the same trxID (double tap = same transaction),
    // while a bumped attempt number mints a new one.
    const trxID = buildPaymentReference({
      serviceType,
      agencySlug,
      branchSlug,
      uniqueId: missionId ? `${missionId}-${attemptKey}` : attemptKey,
    });
    replayRef = trxID;

    // ── 3b. Channel validation (routing itself happens at dispatch) ────────
    //    Unknown channels are rejected here; everything known goes through
    //    the DB-driven fallback router (Fapshi → Notch Pay drain).
    if (!fapshiSupportsMethod(rawService) && !mesombSupportsMethod(rawService)) {
      return NextResponse.json({ error: 'UNSUPPORTED_METHOD' }, { status: 400 });
    }
    const methodUpper = rawService.toUpperCase();

    // ── 4. Fetch customer info (best-effort) ─────────────────────────────────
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
    } catch (err) {
      // non-fatal — customer info is optional in the contract
      console.warn('[Payments] rider info fetch failed, continuing without profile:', (err as Error).message);
    }

    // ── 5. Persist transaction as PENDING before any external call ───────────
    //    Doc key = trxID (the prefixed reference). This lets the webhook
    //    handler look it up directly via `transactions.doc(reference)`.
    //    Use a transaction to atomically create both docs and update the manifest.
    const transactionRef = db.collection('transactions').doc(trxID);
    const userTransactionRef = db.collection('users').doc(paymentData.userId).collection('transactions').doc(trxID);

    const methodLabel = rawService.toUpperCase() === 'ORANGE'
      ? 'Orange Money'
      : 'MTN Mobile Money';

    // Shared multi-service tracking fields (mirrored on both docs + Supabase).
    // `service` + `uid` back the composite indexes in firestore.indexes.json
    // (transactions/service/status/createdAt, transactions/uid/gateway/createdAt)
    // and the ownership checks in firestore.rules.
    // NOTE: `gateway` is a placeholder until dispatch — the fallback router
    // owns the final provider and sections 7/8 overwrite it (+fallbackFrom).
    const trackingFields = {
      gateway: 'pending',
      provider: 'pending',
      service: serviceCode,
      serviceCode,
      uid: paymentData.userId,
      agencyId,
      agencySlug,
      branchId,
      branchSlug,
      methodLabel,
    };

    await db.runTransaction(async (t) => {
      // Create the transaction document
      const txDoc = db.collection('transactions').doc(trxID);
      t.create(txDoc, {
        id: trxID,
        paymentRequestId, // reverse-lookup key for payment_requests doc
        userId: paymentData.userId,
        amount: netAmount,
        fee: protocolFee,
        totalAmount: totalToCharge,
        type: paymentData.type === 'TOPUP' ? 'credit' : 'payment',
        status: 'pending',
        details: paymentData.details || (paymentData.type === 'TOPUP' ? 'Wallet Top-Up' : 'Service Settlement'),
        serviceType,
        ...trackingFields,
        method: methodLabel,
        phone: rawPhone,
        reference: trxID,
        transactionDate: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      const userTxDoc = db.collection('users').doc(paymentData.userId).collection('transactions').doc(trxID);
      t.create(userTxDoc, {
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
        ...trackingFields,
        method: methodLabel,
        reference: trxID,
        transactionDate: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      // Update the payment manifest to PROCESSING
      t.update(paymentRef, {
        fee: protocolFee,
        totalToCharge,
        trxID,
        reference: trxID,
        status: 'PROCESSING',
        ...trackingFields,
        updatedAt: Timestamp.now(),
      });
    });

    // ── 5b. Mirror PENDING state to Supabase (fire-and-forget) ───────────────
    //    Deferred until after dispatch so the REAL gateway is mirrored (the
    //    router may fall back). See section 8b.
    const pendingMirror = {
      firebaseRef: trxID,
      userId: paymentData.userId,
      serviceType,
      serviceId: missionId ?? null,
      amountXaf: netAmount,
      serviceCode,
      agencyId,
      agencySlug,
      branchId,
      branchSlug,
      initiatedAt: new Date().toISOString(),
    };

    // ── 6. Dispatch through the fallback router (ONE trxID, no double charge)
    const routed = await initiateWithFallback({
      method: methodUpper,
      type: serviceType,
      reference: trxID,
      amount: totalToCharge,
      currency: 'XAF',
      feesMinor: protocolFee,
      buildInput: () => ({
        phone: rawPhone || undefined,
        amount: totalToCharge,
        service: methodUpper,
        type: serviceType,
        userId: paymentData.userId,
        reference: trxID,
        mode: 'asynchronous',
        customer: Object.keys(customer).length > 0 ? customer : undefined,
        agencyId,
        agencySlug,
        branchId,
        branchSlug,
        serviceCode,
      }),
    });
    const dispatch = routed.result;
    const gateway = routed.provider ?? 'none';
    const fallback = routed.fallbackFrom !== null;

    // ── 7. Handle DISPATCH result ────────────────────────────────────────────
    if (!dispatch.success) {
      const errorCode = dispatch.error || 'GATEWAY_ERROR';
      console.error(`[${gateway}] dispatch failed:`, errorCode, routed.fallbackReason ? `(fallback: ${routed.fallbackReason})` : '');

      const batch = db.batch();
      batch.update(paymentRef, {
        status: 'FAILED',
        failureCode: errorCode,
        gateway,
        gatewayRef: null,
        fallbackFrom: routed.fallbackFrom,
        fallbackReason: routed.fallbackReason,
        updatedAt: Timestamp.now(),
      });
      batch.update(transactionRef, {
        status: 'failed',
        errorCode,
        gateway,
        fallbackFrom: routed.fallbackFrom,
        fallbackReason: routed.fallbackReason,
        updatedAt: Timestamp.now(),
      });
      // Also update the user transaction doc
      const userTxCol = db.collection('users').doc(paymentData.userId).collection('transactions');
      const userTxDoc = userTxCol.doc(trxID);
      batch.update(userTxDoc, {
        status: 'failed',
        errorCode,
        gateway,
        fallbackFrom: routed.fallbackFrom,
        fallbackReason: routed.fallbackReason,
        updatedAt: Timestamp.now(),
      });
      await batch.commit();

      const retryableGatewayErrors = new Set(['GATEWAY_BLOCKED', 'NETWORK_ERROR', 'TIMEOUT', 'MALFORMED_RESPONSE', 'HTTP_502', 'HTTP_503', 'HTTP_504', 'GATEWAY_ERROR', 'INIT_FAILED', 'NO_PROVIDER']);
      const retryable = retryableGatewayErrors.has(errorCode);
      const message = errorCode === 'GATEWAY_BLOCKED'
        ? 'The payment gateway is temporarily unavailable. No payment was completed. Please wait a few minutes and try again, or use another payment method.'
        : retryable
          ? 'The payment service is temporarily unavailable. No payment was completed. Please try again shortly.'
          : 'Payment could not be processed. Please verify your details and try again.';
      return NextResponse.json(
        { error: errorCode, reason: errorCode, status: 'failed', message, retryable, gateway, fallbackFrom: routed.fallbackFrom, fallbackReason: routed.fallbackReason },
        { status: retryable ? 503 : 502 }
      );
    }

    // ── 8. Mark transaction as PROCESSING — webhook will finalize ─────────────
    const gatewayRef = dispatch.notchReference || dispatch.providerRef || trxID;

    const batch = db.batch();
    batch.update(transactionRef, {
      status: 'processing',
      gateway,
      gatewayRef,
      notchReference: dispatch.notchReference || null,
      fallbackFrom: routed.fallbackFrom,
      fallbackReason: routed.fallbackReason,
      updatedAt: Timestamp.now(),
    });
    batch.update(paymentRef, {
      status: 'PROCESSING',
      gateway,
      gatewayRef,
      notchReference: dispatch.notchReference || null,
      fallbackFrom: routed.fallbackFrom,
      fallbackReason: routed.fallbackReason,
      updatedAt: Timestamp.now(),
    });
    // Also update the user transaction doc
    const userTxCol = db.collection('users').doc(paymentData.userId).collection('transactions');
    const userTxDoc = userTxCol.doc(trxID);
    batch.update(userTxDoc, {
      status: 'processing',
      gateway,
      gatewayRef,
      notchReference: dispatch.notchReference || null,
      fallbackFrom: routed.fallbackFrom,
      fallbackReason: routed.fallbackReason,
      updatedAt: Timestamp.now(),
    });
    await batch.commit();

    // ── 8b. Mirror PENDING state to Supabase with the REAL gateway ────────────
    syncPaymentPending({
      ...pendingMirror,
      provider: gateway,
      providerRef: gatewayRef,
      gateway,
    });

    // ── 9. Return "dispatched/processing" + trxID to client ──────────────────
    // MTN/Orange: "check your phone". Fapshi has no card payments, so there is
    // no hosted-checkout URL to open (authorizationUrl is null for Direct Pay).
    const isCard = false;
    return NextResponse.json({
      success: true,
      status: 'processing',
      trxID,
      reference: trxID,
      amount: netAmount,
      fee: protocolFee,
      total: totalToCharge,
      currency: 'XAF',
      attemptKey,
      gateway,
      gatewayRef,
      notchReference: dispatch.notchReference || null,
      authorizationUrl: dispatch.authorizationUrl || null,
      // Fallback visibility for support/telemetry — MeSomb used when Notch is
      // unconfigured, unhealthy, or its circuit is open.
      fallback: fallback || false,
      fallbackFrom: routed.fallbackFrom,
      fallbackReason: routed.fallbackReason,
      serviceCode,
      agencySlug,
      branchSlug,
      message: dispatch.authorizationUrl && isCard
        ? 'Open the secure checkout to complete payment.'
        : 'Payment dispatched. Confirm the prompt on your handset.',
    });

  } catch (error) {
    const errMsg = (error as Error).message || String(error);
    const errCode = (error as { code?: unknown }).code;
    console.error('[Payments] Unexpected error in initiate:', { code: errCode, message: errMsg });
    if (errMsg.includes('PERMISSION_DENIED') || errMsg.includes('permission denied') || errCode === 7) {
      return NextResponse.json({ error: 'PERMISSION_DENIED', status: 'failed', detail: errMsg }, { status: 403 });
    }
    // Idempotency replay: the transaction doc (keyed by trxID) already
    // exists — a double tap / retry of the SAME attempt. Never a 500 and
    // never a second charge: return the existing transaction and its live
    // status so the client converges on the one true record.
    if ((errCode === 6 || /ALREADY_EXISTS|already exists/i.test(errMsg)) && replayRef) {
      try {
        const db = getDb();
        const existing = await db.collection('transactions').doc(replayRef).get();
        const trxID = replayRef;
        if (existing.exists) {
          const d = existing.data()!;
          if (d.userId !== callerUid) {
            return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
          }
          const existingStatus = String(d.status || 'pending').toLowerCase();
          if (existingStatus === 'success' || existingStatus === 'completed') {
            return NextResponse.json({ error: 'DUPLICATE_PAYMENT', status: 'success', trxID, reference: trxID }, { status: 409 });
          }
          return NextResponse.json({
            success: true,
            status: existingStatus,
            trxID,
            reference: trxID,
            amount: d.amount ?? 0,
            fee: d.fee ?? 0,
            total: d.totalAmount ?? d.amount ?? 0,
            currency: 'XAF',
            gateway: d.gateway ?? null,
            gatewayRef: d.gatewayRef ?? null,
            duplicate: true,
            message: 'This attempt was already submitted — showing the existing transaction.',
          });
        }
      } catch {
        // Fall through to the generic duplicate below.
      }
      return NextResponse.json({ error: 'DUPLICATE_PAYMENT', status: 'failed', detail: 'A payment with this reference already exists.' }, { status: 409 });
    }
    // A genuine missing order already returned 404 above (pSnap.exists === false).
    // A NOT_FOUND/5 error reaching this catch is server-side (missing transaction
    // doc, bad collection path, wrong project/database), so it must not present
    // as a missing order — return 500/503 with a support reference instead.
    const referenceId = `PYT-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const transient = errCode === 14 || errCode === 4 || /UNAVAILABLE|DEADLINE|TIMEOUT|NETWORK/i.test(errMsg);
    return NextResponse.json({ error: transient ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_ERROR', status: 'failed', referenceId, detail: 'An unexpected error occurred. Contact support with reference: ' + referenceId }, { status: transient ? 503 : 500 });
  }
}, {
  rateLimitConfig: { max: 10, windowMs: 60_000 }
});