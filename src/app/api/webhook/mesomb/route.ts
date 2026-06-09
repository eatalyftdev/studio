import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { triggerWalletFunded } from '@/lib/mail/triggers';
import { notifyUser, fetchUserForNotification, NotificationEvent } from '@/lib/notifications';
import { syncPaymentFinal } from '@/lib/payment-sync';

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
  // Always respond 200 immediately so MeSomb does not retry
  const okResponse = new NextResponse(
    JSON.stringify({ received: true }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );

  let rawBody = '';
  try {
    rawBody = await request.text();
  } catch (err) {
    console.error('[MeSomb Webhook] Failed to read body:', err);
    return okResponse;
  }

  // Process asynchronously — never block the 200 response
  processWebhook(rawBody).catch(err => {
    console.error('[MeSomb Webhook] Async processing error:', err);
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
    console.error('[MeSomb Webhook] Invalid JSON:', err);
    return;
  }

  console.log('[MeSomb Webhook] Received:', JSON.stringify(event));

  // MeSomb sends `reference` — support fallbacks for legacy payloads
  const reference = event.reference || event.trxID || event.transactionRef;
  if (!reference) {
    console.warn('[MeSomb Webhook] Missing transaction reference');
    return;
  }

  // ── STATUS NORMALIZATION ─────────────────────────────────────────────────
  // Map ONLY event.status → internal enum. event.message is a display string
  // (e.g. "By EataLyft") and MUST NOT be used for status logic.
  const rawStatus = (event.status || '').toUpperCase().trim();

  let newStatus: 'success' | 'failed' | 'processing';
  if (rawStatus === 'SUCCESSFUL' || rawStatus === 'SUCCESS' || rawStatus === 'COMPLETED' || rawStatus === 'PAID') {
    newStatus = 'success';
  } else if (rawStatus === 'FAILED' || rawStatus === 'FAIL' || rawStatus === 'ERROR' || rawStatus === 'CANCELLED' || rawStatus === 'EXPIRED') {
    newStatus = 'failed';
  } else {
    newStatus = 'processing';
    console.log('[MeSomb Webhook] Unknown status, leaving as processing:', rawStatus);
    return;
  }

  try {
    const transactionRef = db.collection('transactions').doc(reference);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) {
      console.warn('[MeSomb Webhook] Transaction not found:', reference);
      return;
    }

    const txData = txSnap.data()!;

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

    await db.runTransaction(async (tx) => {
      // 1. Update the transaction record
      tx.update(transactionRef, {
        status: newStatus,
        gatewayTrxId: event.fin_trx_id || event.pk || null,
        mesombPk: event.pk || null,
        webhookPayload: event,
        updatedAt: FieldValue.serverTimestamp(),
      });

      // 1b. Write to payments/{reference} — this is the Firestore doc the
      //     microservice contract specifies for client-side realtime listeners.
      //     Keeps the checkout listener working whether the event arrives via
      //     the main app's webhook or the microservice's direct Firestore write.
      tx.set(db.collection('payments').doc(reference), {
        status:    newStatus === 'success' ? 'SUCCESS' : 'FAILED',
        trxID:     reference,
        finTrxId:  event.fin_trx_id || null,
        mesombPk:  event.pk || null,
        amount:    txData.amount,
        service:   event.service || null,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });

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
      const prDocId = txData.paymentRequestId || reference;
      const prRef = db.collection('payment_requests').doc(prDocId);
      const prSnap = await tx.get(prRef);
      prData = prSnap.exists ? (prSnap.data() ?? null) : null;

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

      // 5. Finalize payment_request status
      if (prSnap.exists) {
        tx.update(prRef, {
          status: newStatus === 'success' ? 'SUCCESS' : 'FAILED',
          completedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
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
      serviceId:    (prData as any)?.missionMetadata?.id ?? null,
      amountXaf:    txData.amount,
      provider:     event.service || txData.method,
      providerRef:  event.fin_trx_id || event.pk || null,
      status:       newStatus,
      metadata:     { webhookEvent: event },
      completedAt:  new Date().toISOString(),
    });

    // ── POST-COMMIT: NOTIFICATIONS ───────────────────────────────────────────
    // Fire notifications after the DB transaction commits so failures here
    // don't affect data integrity. These are best-effort.
    if (txData.userId) {
      firePaymentNotifications({
        userId: txData.userId,
        status: newStatus,
        amount: txData.amount ?? 0,
        reference,
        operator: event.service || txData.method || 'Mobile Money',
        txData,
      }).catch(err => console.warn('[MeSomb Webhook] Notification error:', err.message));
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

async function firePaymentNotifications(p: NotifyParams) {
  const db = getDb();
  const user = await fetchUserForNotification(p.userId);
  if (!user) return;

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
