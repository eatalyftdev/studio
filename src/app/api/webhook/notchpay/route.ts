import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import { triggerWalletFunded } from '@/lib/mail/triggers';
import { notifyUser, fetchUserForNotification, NotificationEvent } from '@/lib/notifications';
import { syncPaymentFinal } from '@/lib/payment-sync';
import { parseNotchEvent, retrievePayment } from '@/lib/notchpay-service';
import { notchpayProvider } from '@/lib/payments/providers/notchpay';

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * @fileOverview Notch Pay Webhook Handler — SINGLE source of truth.
 * Order: RAW body → x-notch-signature (400/401) → parse → notchpay_events
 * dedup (duplicate → 200 no-op) → retrievePayment re-verify → amount check
 * (mismatch → review, no credit) → Firestore txn → payment:status → sync.
 */
export async function POST(request: NextRequest) {
  const json = (body: unknown, status: number) =>
    new NextResponse(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  let rawBody = '';
  try {
    rawBody = await request.text();
  } catch (err) {
    console.error('[Notch Webhook] Failed to read body:', err);
    return json({ received: false }, 400);
  }

  // ── SIGNATURE VERIFICATION (fail closed, Notch scheme) ────────────────────
  // x-notch-signature = HMAC-SHA256 hex of RAW body with NOTCHPAY_WEBHOOK_HASH.
  // No timestamp → replay protection comes from event-id dedup + re-verify.
  const check = notchpayProvider.verifyWebhook
    ? notchpayProvider.verifyWebhook(rawBody, request.headers)
    : { ok: false, reason: 'verifier missing' };
  if (!check.ok) {
    return json({ received: false, error: check.reason }, check.reason.includes('Empty') ? 400 : 401);
  }

  const parsed = parseNotchEvent(rawBody);
  if (!parsed || parsed.kind !== 'payment') return json({ received: true }, 200);

  try {
    await processWebhook(rawBody, parsed as never);
  } catch (err) {
    console.error('[Notch Webhook] Processing error (acknowledged):', err);
  }

  return json({ received: true }, 200);
}

async function processWebhook(rawBody: string, parsed: { eventId: string | null; type: string; status: 'success' | 'failed' | 'processing'; trxID: string | null; notchReference: string | null; amount: number | null; currency: string | null; data: any }) {
  const db = getDb();
  if (!db || !rawBody) return 'ignored' as const;
  let event: any = null;
  try { event = JSON.parse(rawBody); } catch { return 'ignored' as const; }

  // ── Event-id dedup BEFORE business logic (replay protection) ────────────
  if (parsed.eventId) {
    const evRef = db.collection('notchpay_events').doc(parsed.eventId);
    const existing = await evRef.get().catch(() => null);
    if (existing && existing.exists) return 'duplicate' as const;
    try {
      await evRef.create({ id: parsed.eventId, type: parsed.type, raw: event, receivedAt: FieldValue.serverTimestamp() });
    } catch { return 'duplicate' as const; }
  }

  const reference = parsed.trxID;
  if (!reference) return 'ignored' as const;

  // ── Re-verify: webhook is trigger, API is truth ─────────────────────────
  let newStatus = parsed.status;
  let verified: any = parsed.data || {};
  let verifiedAmount: number | null = parsed.amount;
  let verifiedCurrency: string | null = parsed.currency;
  let notchReference: string | null = parsed.notchReference;
  try {
    const r = await retrievePayment(parsed.notchReference || reference);
    if (r.ok) {
      const txv: any = r.transaction || {};
      newStatus = r.status;
      verified = txv;
      if (typeof txv.amount === 'number') verifiedAmount = txv.amount;
      if (typeof txv.currency === 'string') verifiedCurrency = txv.currency;
      if (typeof txv.reference === 'string' && !txv.reference.startsWith('EATALYFT-')) notchReference = txv.reference;
    }
  } catch (e: any) { console.warn('[Notch Webhook] re-verify failed, using event:', e?.message); }

  try {
    const transactionRef = db.collection('transactions').doc(reference);
    const txSnap = await transactionRef.get();

    if (!txSnap.exists) return 'ignored' as const;

    const txData = txSnap.data()!;
    const userTransactionRef = db.collection('users').doc(txData.userId).collection('transactions').doc(reference);

    // ── IDEMPOTENCY GUARD ────────────────────────────────────────────────────
    const currentStatus = (txData.status || '').toLowerCase();
    if (currentStatus === newStatus) return 'duplicate' as const;
    if (currentStatus === 'success') return 'duplicate' as const;
    if (currentStatus === 'review') return 'duplicate' as const;

    // ── Amount integrity (fail closed → review, alert, no credit) ──────────
    if (newStatus === 'success' && typeof verifiedAmount === 'number') {
      const expectedTotal = Number(txData.totalAmount ?? txData.amount ?? 0);
      const expectedCurrency = String(txData.currency || 'XAF').toUpperCase();
      const gotCurrency = String(verifiedCurrency || 'XAF').toUpperCase();
      if (Math.round(verifiedAmount) !== Math.round(expectedTotal) || gotCurrency !== expectedCurrency) {
        await transactionRef.set({
          status: 'review',
          reviewReason: 'AMOUNT_MISMATCH',
          expectedAmount: expectedTotal,
          receivedAmount: verifiedAmount,
          expectedCurrency,
          receivedCurrency: gotCurrency,
          notchReference: notchReference || null,
          webhookPayload: event,
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        console.error('[Notch Webhook] AMOUNT_MISMATCH', { reference, expectedTotal, verifiedAmount });
        return 'ok' as const;
      }
    }

    // ── FIRESTORE TRANSACTION (atomic update) ────────────────────────────────
    let prData: FirebaseFirestore.DocumentData | null = null;
    const prDocId = txData.paymentRequestId || reference;
    const prRef = db.collection('payment_requests').doc(prDocId);

    await db.runTransaction(async (tx) => {
      const gatewayTrxId = notchReference || (verified as any)?.id || null;
      tx.update(transactionRef, {
        status: newStatus,
        gateway: 'notchpay',
        gatewayTrxId,
        notchReference: notchReference || null,
        webhookPayload: event,
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.set(userTransactionRef, {
        status: newStatus,
        gateway: 'notchpay',
        gatewayTrxId,
        notchReference: notchReference || null,
        webhookPayload: event,
        updatedAt: FieldValue.serverTimestamp(),
        ...(newStatus !== 'processing' ? { completedAt: FieldValue.serverTimestamp() } : {}),
      }, { merge: true });

      tx.set(db.collection('payments').doc(reference), {
        status:    newStatus === 'success' ? 'SUCCESS' : newStatus === 'failed' ? 'FAILED' : 'PROCESSING',
        trxID:     reference,
        finTrxId:  gatewayTrxId,
        notchReference: notchReference || null,
        amount:    txData.amount,
        service:   (verified as any)?.channel || txData.method || null,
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

    console.log('[Notch Webhook] Processed:', reference, '→', newStatus);

    syncPaymentFinal({
      firebaseRef:  reference,
      userId:       txData.userId,
      serviceType:  txData.serviceType,
      serviceCode:  txData.serviceCode ?? null,
      serviceId:    (prData as any)?.missionMetadata?.id ?? null,
      amountXaf:    txData.amount,
      provider:     'notchpay',
      gateway:      'notchpay',
      providerRef: notchReference,
      agencyId:     txData.agencyId ?? null,
      agencySlug:   txData.agencySlug ?? null,
      branchId:     txData.branchId ?? null,
      branchSlug:   txData.branchSlug ?? null,
      status:       newStatus,
      metadata:     { webhookEvent: event },
      completedAt:  new Date().toISOString(),
    });

    if (txData.userId && newStatus !== 'processing') {
      firePaymentNotifications({
        userId: txData.userId,
        status: newStatus as 'success' | 'failed',
        amount: txData.amount ?? 0,
        reference,
        operator: (verified as any)?.channel || txData.method || 'Mobile Money',
        txData,
      }).catch(err => console.warn('[Notch Webhook] Notification error:', err.message));
    }

    if (txData.userId) {
      emitRealtimePayment({
        userId: txData.userId,
        reference,
        status: newStatus,
        amount: txData.amount ?? 0,
        operator: (verified as any)?.channel || txData.method || 'Mobile Money',
      });
    }
    return 'ok' as const;

  } catch (err) {
    console.error('[Notch Webhook] Firestore error for', reference, ':', err);
    return 'ok' as const;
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
  }).catch((err) => console.warn('[Notch Webhook] Realtime emit failed:', err?.message));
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
  if (!shouldSend) return;

  try {
    if (p.status === 'success') {
      const walletSnap = await db.collection('wallets').doc(p.userId).get();
      const newBalance = Number(walletSnap.data()?.balance ?? 0);
      const amount = Number(p.amount);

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
        }).catch(err => console.warn('[Notch Webhook] Email error:', err.message));
      }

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

      console.log('[Notch Webhook] Success notifications sent for', p.reference);
    } else {
    const userReason = 'Payment could not be completed — please try again';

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
    ).catch(err => console.warn('[Notch Webhook] FCM fail-notify error:', err.message));
    }
    await notificationRef.set({ status: 'sent', sentAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  } catch (err: any) {
    await notificationRef.set({ status: 'failed', error: err?.message ?? String(err), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    throw err;
  }
}
