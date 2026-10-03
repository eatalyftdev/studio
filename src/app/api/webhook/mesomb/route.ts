import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { triggerWalletFunded } from '@/lib/mail/triggers';
import { notifyUser, fetchUserForNotification, NotificationEvent } from '@/lib/notifications';
import { syncPaymentFinal } from '@/lib/payment-sync';
import { verifyMeSombSignature } from '@/lib/payments/webhook';
import { normalizePaymentStatus } from '@/lib/payment-status';

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * @fileOverview MeSomb Webhook Handler
 *
 * ARCHITECTURE CONTRACT:
 * ──────────────────────────────────────────────────────────────────────────────
 * This is the SINGLE source of truth for payment outcomes.
 *
 * Rules:
 * 1. ALWAYS return HTTP 200 immediately — MeSomb retries on non-200.
 * 2. Process ONLY event.status — NEVER use event.message for status logic.
 * 3. Status mapping:
 *      "SUCCESSFUL" → "success"
 *      "FAILED"     → "failed"
 *      anything else → leave as "processing"
 * 4. Wallet credit happens HERE and ONLY HERE — never in initiate route.
 * 5. Mission activation happens HERE and ONLY HERE.
 * 6. User notifications (FCM + WhatsApp) are sent HERE after status update.
 * 7. Idempotency guard prevents double-processing of duplicate webhook calls.
 * ──────────────────────────────────────────────────────────────────────────────
 *
 * Example payload (FAILED):
 * {
 *   "pk": "dc364e5c-...",
 *   "status": "FAILED",          ← only field used for status determination
 *   "amount": 4995.5,
 *   "fees": 154.5,
 *   "reference": "EATALYFT-WALLET-...",
 *   "service": "MTN",
 *   "b_party": "237654068551",
 *   "message": "By EataLyft"    ← IGNORED for status logic
 * }
 */
export async function POST(request: NextRequest) {
  const json = (body: unknown, status: number) =>
    new NextResponse(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  let rawBody = '';
  try {
    rawBody = await request.text();
  } catch (err) {
    console.error('[MeSomb Webhook] Failed to read body:', err);
    return json({ received: false }, 400);
  }

  // ── SIGNATURE VERIFICATION (fail closed) ──────────────────────────────────
  // Spec: docs.mesomb.com/development/webhooks/verifying-signatures
  // X-MeSomb-Webhook-Signature: t=<unix_ts>,v1=<hmac-sha256 hex>
  // Signed payload = `<ts>.<raw_body>` — HMAC-SHA256 with MESOMB_WEBHOOK_SECRET.
  // 5-minute timestamp tolerance blocks replay attacks; forged or tampered
  // events are rejected with 401 and NEVER reach the business logic.
  const check = verifyMeSombSignature(rawBody, request.headers.get('x-mesomb-webhook-signature'));
  if (!check.ok) {
    console.warn(`[MeSomb Webhook] Rejected event: ${check.reason}`);
    return json({ received: false, error: check.reason }, 401);
  }

  // Await durable Firestore processing before acknowledging the event. This
  // prevents serverless runtimes from terminating the async work after 200 OK.
  // Signature-valid duplicates and unknown references are still acknowledged
  // with 200 so MeSomb does not retry them forever.
  try {
    await processWebhook(rawBody, request.headers);
  } catch (err) {
    console.error('[MeSomb Webhook] Processing error (acknowledged):', err);
  }

  return json({ received: true }, 200);
}

async function processWebhook(rawBody: string, _headers?: Headers) {
  const db = getDb();
  if (!db || !rawBody) return;

  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch (err) {
    console.error('[MeSomb Webhook] Invalid JSON:', err);
    return;
  }

  console.log('[MeSomb Webhook] Received:', JSON.stringify(event));

  // Support both legacy flat payloads and the v2 event envelope.
  const transaction = event?.data?.object ?? event;
  const reference = transaction.reference || transaction.trxID || transaction.transactionRef;
  if (!reference) {
    console.warn('[MeSomb Webhook] Missing transaction reference');
    return;
  }

  // ── STATUS NORMALIZATION ─────────────────────────────────────────────────
  // Map ONLY event.status → internal enum. event.message is a display string
  // (e.g. "By EataLyft") and MUST NOT be used for status logic.
  const rawStatus = (transaction.status || '').toUpperCase().trim();
  const newStatus = normalizePaymentStatus(
    rawStatus,
    event?.event_type || event?.type || event?.data?.event_type || event?.data?.type
  );

  if (newStatus === 'processing' && rawStatus && !['PENDING', 'INITIATED', 'PROCESSING', 'QUEUED', 'AUTHORIZED'].includes(rawStatus)) {
    console.warn('[MeSomb Webhook] Unknown status/event, treating as processing:', {
      rawStatus,
      eventType: event?.event_type || event?.type || event?.data?.event_type || event?.data?.type || null,
    });
  }

  try {
    const transactionRef = db.collection('transactions').doc(reference);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) {
      console.warn('[MeSomb Webhook] Transaction not found:', reference);
      return;
    }

    const txData = txSnap.data()!;
    const userTransactionRef = db.collection('users').doc(txData.userId).collection('transactions').doc(reference);

    // ── IDEMPOTENCY GUARD ────────────────────────────────────────────────────
    const currentStatus = (txData.status || '').toLowerCase();
    if (currentStatus === newStatus) {
      console.log('[MeSomb Webhook] Duplicate ignored — already', newStatus, ':', reference);
      return;
    }
    // Don't regress a success back to failed (late duplicate)
    if (currentStatus === 'success') {
      console.log('[MeSomb Webhook] Skipping — already success:', reference);
      return;
    }

    // ── FIRESTORE TRANSACTION (atomic update) ────────────────────────────────
    let prData: FirebaseFirestore.DocumentData | null = null;
    const prDocId = txData.paymentRequestId || reference;
    const prRef = db.collection('payment_requests').doc(prDocId);

    await db.runTransaction(async (tx) => {
      // 1. Update the transaction record
      const gatewayTrxId = transaction.fin_trx_id || transaction.pk || transaction.id || null;
      tx.update(transactionRef, {
        status: newStatus,
        gateway: 'mesomb',
        gatewayTrxId,
        mesombPk: transaction.pk || transaction.id || null,
        webhookPayload: event,
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.set(userTransactionRef, {
        status: newStatus,
        gateway: 'mesomb',
        gatewayTrxId,
        mesombPk: transaction.pk || transaction.id || null,
        webhookPayload: event,
        updatedAt: FieldValue.serverTimestamp(),
        ...(newStatus !== 'processing' ? { completedAt: FieldValue.serverTimestamp() } : {}),
      }, { merge: true });

      // 1b. Write to payments/{reference} — this is the Firestore doc the
      //     microservice contract specifies for client-side realtime listeners.
      //     Keeps the checkout listener working whether the event arrives via
      //     the main app's webhook or the microservice's direct Firestore write.
      tx.set(db.collection('payments').doc(reference), {
        status:    newStatus === 'success' ? 'SUCCESS' : 'FAILED',
        trxID:     reference,
        gateway:   'mesomb',
        finTrxId:  transaction.fin_trx_id || transaction.id || null,
        mesombPk:  transaction.pk || transaction.id || null,
        amount:    txData.amount,
        service:   transaction.service || null,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

      // Resolve the original payment request for every terminal state. The
      // wallet UI listens to this document, while the gateway webhook is keyed
      // by the prefixed transaction reference.
      const prSnap = await tx.get(prRef);
      prData = prSnap.exists ? (prSnap.data() ?? null) : null;

      // Always finalize payment_requests for success and failure/cancellation.
      if (prSnap.exists && newStatus !== 'processing') {
        tx.update(prRef, {
          status: newStatus === 'success' ? 'SUCCESS' : 'FAILED',
          completedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      // Everything below only applies to successful payments
      if (newStatus !== 'success') return;

      // 2. Credit wallet (TOPUP / credit transactions only)
      //    This is the ONLY place wallets are credited — never in initiate route.
      const isTopUp = txData.type === 'credit' || txData.serviceType === 'Wallet' || txData.serviceType === 'Top-Up';
      if (isTopUp && txData.userId && txData.amount > 0) {
        const walletRef = db.collection('wallets').doc(txData.userId);
        tx.set(
          walletRef,
          {
            balance: FieldValue.increment(txData.amount),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      }

      // 3. Load payment request and activate mission if present
      //    txData.paymentRequestId is the Firestore auto-ID of the payment_requests doc.
      //    reference is the prefixed trxID (EATALYFT-*), which is now the transactions doc ID.
      if (prData && prData.missionMetadata) {
        const { type: mType, id: mId } = prData.missionMetadata;
        const collMap: Record<string, string> = {
          Ride: 'rides', Parcel: 'parcels', Food: 'food_orders',
          Bus: 'bus', Handyman: 'handyman_jobs', Nanny: 'nanny_jobs',
        };
        const statusMap: Record<string, string> = {
          Ride: 'searching', Parcel: 'requested', Food: 'pending',
          Bus: 'booked', Handyman: 'requested', Nanny: 'requested',
        };
        const missionCol = collMap[mType];
        if (missionCol && mId) {
          const mUpdate: Record<string, any> = {
            paymentStatus: 'paid',
            updatedAt: FieldValue.serverTimestamp(),
          };
          if (statusMap[mType]) mUpdate.status = statusMap[mType];
          tx.update(db.collection(missionCol).doc(mId), mUpdate);
        }
      }

      // 4. Promo / influencer payout (65/35 split)
      const promoId = prData?.promoId;
      if (promoId && prData && prData.discountAmount > 0) {
        const promoRef = db.collection('promo_codes').doc(promoId);
        const promoSnap = await tx.get(promoRef);
        const promo = promoSnap.exists ? promoSnap.data() : null;

        if (promo?.creatorId && promo.creatorId !== 'none') {
          const adminCommission = Math.round(prData.discountAmount * 0.35);
          const influencerYield = prData.discountAmount - adminCommission;
          const ADMIN_UID = process.env.ADMIN_UID || '';

          tx.set(
            db.collection('wallets').doc(promo.creatorId),
            { balance: FieldValue.increment(influencerYield), updatedAt: FieldValue.serverTimestamp() },
            { merge: true }
          );
          tx.set(
            db.collection('wallets').doc(ADMIN_UID),
            { balance: FieldValue.increment(adminCommission), updatedAt: FieldValue.serverTimestamp() },
            { merge: true }
          );
          tx.update(db.collection('influencers').doc(promo.creatorId), {
            revenue: FieldValue.increment(influencerYield),
            balance: FieldValue.increment(influencerYield),
          });
        }
      }

      // payment_requests was finalized above before successful-only work.
    });

    console.log('[MeSomb Webhook] Processed:', reference, '→', newStatus);

    // ── POST-COMMIT: SUPABASE SYNC ───────────────────────────────────────────
    // Mirror the final payment status to Supabase and update the related
    // service row (ride / food_order / parcel) with payment_status: 'paid'.
    // Fire-and-forget — never blocks or fails the webhook response.
    syncPaymentFinal({
      firebaseRef:  reference,
      userId:       txData.userId,
      serviceType:  txData.serviceType,
      serviceCode:  txData.serviceCode ?? null,
      serviceId:    (prData as any)?.missionMetadata?.id ?? null,
      amountXaf:    txData.amount,
      provider:     'mesomb',
      gateway:      'mesomb',
      providerRef: transaction.fin_trx_id || transaction.pk || transaction.id || null,
      agencyId:     txData.agencyId ?? null,
      agencySlug:   txData.agencySlug ?? null,
      branchId:     txData.branchId ?? null,
      branchSlug:   txData.branchSlug ?? null,
      status:       newStatus,
      metadata:     { webhookEvent: event },
      completedAt:  new Date().toISOString(),
    });

    // ── POST-COMMIT: NOTIFICATIONS ───────────────────────────────────────────
    // Fire notifications after the DB transaction commits so failures here
    // don't affect data integrity. These are best-effort.
    if (txData.userId && newStatus !== 'processing') {
      firePaymentNotifications({
        userId: txData.userId,
        status: newStatus,
        amount: txData.amount ?? 0,
        reference,
        operator: transaction.service || txData.method || 'Mobile Money',
        txData,
      }).catch(err => console.warn('[MeSomb Webhook] Notification error:', err.message));
    }

    // ── POST-COMMIT: REALTIME PUSH (mobile + PWA) ────────────────────────────
    // Emit a live `payment:status` event to the user's socket room so checkout
    // and wallet screens update instantly. Fire-and-forget — never blocks the
    // webhook 200. Firestore listeners remain the fallback source of truth.
    if (txData.userId) {
      emitRealtimePayment({
        userId: txData.userId,
        reference,
        status: newStatus,
        amount: txData.amount ?? 0,
        operator: transaction.service || txData.method || 'Mobile Money',
      });
    }

  } catch (err) {
    console.error('[MeSomb Webhook] Firestore error for', reference, ':', err);
  }
}

interface NotifyParams {
  userId: string;
  status: 'success' | 'failed';
  amount: number;
  reference: string;
  operator: string;
  txData: any;
}

/**
 * Fire-and-forget WebSocket push of a payment status change to a user's room.
 * Uses the WebSocket Engine internal endpoint (WEBSOCKET_INTERNAL_URL),
 * authenticated with WEBSOCKET_SECRET. Non-fatal on failure.
 */
function emitRealtimePayment(opts: { userId: string; reference: string; status: string; amount: number; operator: string }): void {
  const secret = process.env.WEBSOCKET_SECRET || '';
  const wsUrl = process.env.WEBSOCKET_INTERNAL_URL || 'http://localhost:3001';
  fetch(`${wsUrl}/internal/emit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-ws-secret': secret },
    body: JSON.stringify({
      event: 'payment:status',
      userId: opts.userId,
      data: {
        reference: opts.reference,
        status: opts.status,
        amount: opts.amount,
        operator: opts.operator,
        timestamp: Date.now(),
      },
    }),
    signal: AbortSignal.timeout(3000),
  }).catch((err) => console.warn('[MeSomb Webhook] Realtime emit failed:', err?.message));
}

async function firePaymentNotifications(p: NotifyParams) {
  const db = getDb();
  const user = await fetchUserForNotification(p.userId);
  if (!user) return;

  const notificationKey = `${p.reference}:${p.status}`;
  const notificationRef = db.collection('payment_notifications').doc(notificationKey);
  const shouldSend = await db.runTransaction(async tx => {
    const existing = await tx.get(notificationRef);
    if (existing.exists && existing.data()?.status === 'sent') return false;
    tx.set(notificationRef, {
      reference: p.reference,
      userId: p.userId,
      status: 'sending',
      attemptAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return true;
  });
  if (!shouldSend) {
    console.log('[MeSomb Webhook] Notification already sent:', notificationKey);
    return;
  }

  try {
    if (p.status === 'success') {
    // ── Success: wallet funded email + FCM + WhatsApp ──────────────────────
    const walletSnap = await db.collection('wallets').doc(p.userId).get();
    const newBalance = Number(walletSnap.data()?.balance ?? 0);
    const amount = Number(p.amount);

    // Email (transactional, uses Mailgun)
    if (user.email) {
      triggerWalletFunded({
        recipientEmail: user.email,
        status: 'success',
        userName: user.id,
        transactionId: p.reference,
        amount,
        previousBalance: Math.max(0, newBalance - amount),
        newBalance,
        paymentMethod: p.operator,
        dateTime: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
      }).catch(err => console.warn('[MeSomb Webhook] Email error:', err.message));
    }

    // Push (FCM) + WhatsApp — human-readable, no raw gateway strings
    await notifyUser(
      user,
      ['fcm', 'whatsapp'],
      NotificationEvent.WALLET_CREDITED,
      {
        amount: amount.toLocaleString(),
        newBalance: newBalance.toLocaleString(),
        operator: p.operator,
        reference: p.reference,
      }
    );

    console.log('[MeSomb Webhook] Success notifications sent for', p.reference);

  } else {
    // ── Failed: FCM + WhatsApp with human-readable reason ─────────────────
    // We map the MeSomb raw status to a friendly message here.
    // The frontend also has its own human-readable mapping — this is for
    // push/WhatsApp notifications only.
    const userReason = resolveFailureMessage(p.txData?.webhookPayload || {});

    await notifyUser(
      user,
      ['fcm'],
      NotificationEvent.WALLET_DEBITED,
      {
        amount: (p.amount ?? 0).toLocaleString(),
        newBalance: 0,
        reason: userReason,
        reference: p.reference,
      }
    ).catch(err => console.warn('[MeSomb Webhook] FCM fail-notify error:', err.message));

    console.log('[MeSomb Webhook] Failure notification sent for', p.reference);
    }
    await notificationRef.set({ status: 'sent', sentAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  } catch (err: any) {
    await notificationRef.set({ status: 'failed', error: err?.message ?? String(err), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    throw err;
  }
}

/**
 * Returns a human-readable failure reason from the MeSomb webhook payload.
 * This ONLY inspects `status` and numeric fields — NEVER `message` (which is
 * a merchant display string like "By EataLyft", not a failure reason).
 */
function resolveFailureMessage(payload: Record<string, any>): string {
  const status = (payload.status || '').toUpperCase();
  if (status === 'CANCELLED') return 'Payment cancelled by user';
  if (status === 'EXPIRED') return 'USSD session timed out — please retry';
  // fin_trx_id is null for failed transactions in MeSomb
  if (payload.fin_trx_id === null && payload.b_party) {
    return 'Insufficient balance or payment declined by network';
  }
  return 'Payment could not be completed — please try again';
}
