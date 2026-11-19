/**
 * EataLyft PayCore — Fapshi Disbursements Webhook Handler
 * Per Fapshi docs: authenticate via x-wh-secret (constant-time), confirm
 * status via GET /payment-status/{transId} before acting, idempotent on
 * transId + final status.
 * Two distinct endpoints: collections (inbound) and disbursements (outbound).
 * Different webhook secrets: FAPSHI_COLLECTION_WEBHOOK_SECRET vs FAPSHI_DISBURSEMENT_WEBHOOK_SECRET.
 */
import { NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { verifyFapshiWebhookSecret } from '@/lib/payments/providers/fapshi-provider';
import { logServerError } from '@/lib/error-logger';
import { processPaymentNotifications } from '@/lib/payments/notifications';
import { fapshiBaseUrl } from '@/lib/payments/providers/fapshi-provider';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function webhookError(operation: string, code: string, context: Record<string, unknown> = {}): never {
  const enriched = { operation, errorCode: code, timestamp: new Date().toISOString(), ...context };
  console.error('[Payments Webhook] ' + operation + ' error:', enriched);
  throw new Error(JSON.stringify({ operation, errorCode: code, ...context }));
}

/** Confirm payout status via Fapshi API (rate-limited: 6 req/min per transId). */
async function confirmPayoutStatus(providerTransactionId: string, env: 'sandbox' | 'live'): Promise<{ status: string; raw: any } | null> {
  try {
    const base = fapshiBaseUrl(env);
    const headers: Record<string, string> = {
      apiuser: process.env.FAPSHI_PAYOUT_API_USER || '',
      apikey: process.env.FAPSHI_PAYOUT_API_KEY || '',
    };
    const res = await fetch(`${base}/disbursements/payment-status/${encodeURIComponent(providerTransactionId)}`, { headers });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return { status: data.status || 'UNKNOWN', raw: data };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const secretHeader = request.headers.get('x-wh-secret');

    // 1. Authenticate webhook via x-wh-secret (constant-time comparison)
    const configuredSecret = process.env.FAPSHI_WEBHOOK_SECRET || process.env.FAPSHI_DISBURSEMENT_WEBHOOK_SECRET || '';
    if (!verifyFapshiWebhookSecret(secretHeader, configuredSecret)) {
      return NextResponse.json(
        { error: 'Invalid webhook secret', status: 'authentication_error' },
        { status: 401 }
      );
    }

    // 2. Parse payload
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: 'Invalid webhook payload: not JSON', status: 'parse_error' },
        { status: 400 }
      );
    }

    const eventType = payload?.eventType || payload?.type || '';
    const providerTransactionId = payload?.providerTransactionId || payload?.id || payload?.transId;
    const externalReference = payload?.externalReference ?? payload?.externalId ?? payload?.reference;
    const amount = payload?.amount;
    const currency = payload?.currency;
    const webhookStatus = payload?.status || payload?.provider_status || '';

    if (!externalReference) {
      return NextResponse.json(
        { error: 'Missing external reference', status: 'validation_error' },
        { status: 400 }
      );
    }

    // 3. Confirm status via Fapshi API before acting (per Fapshi docs)
    const env = (process.env.FAPSHI_ENV || process.env.FAPSHI_ENVIRONMENT || 'sandbox') as 'sandbox' | 'live';
    const confirmed = await confirmPayoutStatus(providerTransactionId || externalReference, env);
    const finalStatus = confirmed ? mapFapshiWebhookStatus(confirmed.status) : mapFapshiWebhookStatus(webhookStatus);

    // 4. Locate payment intent (payout record)
    const db = getDb();
    const prRef = db.collection('payment_intents').doc(externalReference);
    const prSnap = await prRef.get();

    if (!prSnap.exists) {
      console.warn('[Disbursements Webhook] Received webhook for unknown payment intent:', externalReference);
      return NextResponse.json(
        { status: 'unknown_intent', message: 'Payment intent not found, but webhook was authenticated' },
        { status: 200 }
      );
    }

    const pi = prSnap.data()!;

    // Idempotency check — no double processing
    if (pi.status === 'succeeded' || pi.status === 'failed') {
      console.log('[Disbursements Webhook] Idempotent replay — payout already', pi.status);
      return NextResponse.json(
        { status: pi.status, reference: externalReference, message: 'Already processed' },
        { status: 200 }
      );
    }

    // 5. Verify amounts/references
    const webhookAmount = amount ? Math.round(amount) : 0;
    const expectedGrossAmount = pi.gross_amount_minor || 0;
    const amountTolerance = 1;
    if (Math.abs(webhookAmount - expectedGrossAmount) > amountTolerance && webhookAmount !== expectedGrossAmount) {
      return NextResponse.json(
        { error: 'Amount mismatch in webhook', status: 'amount_mismatch' },
        { status: 400 }
      );
    }

    // 6. Update payment intent state
    const newStatus = finalStatus === 'SUCCESS' ? 'succeeded' : finalStatus === 'FAILED' ? 'failed' : 'processing';
    await prRef.update({
      status: newStatus as any,
      providerTransactionId: providerTransactionId || pi.provider_transaction_id,
      updatedAt: new Date(),
    });

    // 7. Non-blocking financial payout notification
    try {
      await processPaymentNotifications(
        undefined,
        pi.vendor_id || pi.user_id,
        'disbursement',
        newStatus === 'succeeded' ? 'succeeded' : 'failed',
        externalReference,
        amount,
        {
          currency: currency || 'XAF',
          destination: pi.destination || pi.phone_number || 'Compte récepteur',
        }
      );
    } catch (notifyErr) {
      console.error('[Disbursements Webhook] Notification dispatch failed (non-blocking):', (notifyErr as Error).message);
    }

    return NextResponse.json(
      { status: newStatus, reference: externalReference, providerTransactionId: providerTransactionId || pi.provider_transaction_id, message: 'Webhook processed' },
      { status: 200 }
    );
  } catch (error) {
    webhookError('webhook handling', 'INTERNAL_ERROR', { error: (error as Error).message });
    return NextResponse.json(
      { error: 'Internal webhook error', status: 'failed' },
      { status: 500 }
    );
  }
}

function mapFapshiWebhookStatus(status: string): 'SUCCESS' | 'FAILED' | 'PENDING' {
  const v = (status || '').toUpperCase().trim();
  if (v === 'SUCCESSFUL' || v === 'SUCCESS' || v === 'COMPLETED' || v === 'PAID') return 'SUCCESS';
  if (v === 'FAILED' || v === 'FAIL' || v === 'ERROR' || v === 'CANCELLED' || v === 'EXPIRED' || v === 'REJECTED') return 'FAILED';
  return 'PENDING';
}
