/**
 * EataLyft PayCore — Fapshi Collections Webhook Handler
 * Per SPEC §20: authenticate, parse, locate, verify, ledger, update, notify
 */
import { NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { verifyWebhookSignature, parseFapshiWebhook } from '@/lib/security';
import { logServerError } from '@/lib/error-logger';
import { processPaymentNotifications } from '@/lib/payments/notifications';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function webhookError(operation: string, code: string, context: Record<string, unknown> = {}): never {
  const enriched = { operation, errorCode: code, timestamp: new Date().toISOString(), ...context };
  console.error('[Payments Webhook] ' + operation + ' error:', enriched);
  throw new Error(JSON.stringify({ operation, errorCode: code, ...context }));
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-fapshi-signature');

    // 1. Authenticate webhook signature
    const secret = process.env.FAPSHI_COLLECTION_WEBHOOK_SECRET || '';
    if (!verifyWebhookSignature(rawBody, signature, secret)) {
      return NextResponse.json(
        { error: 'Invalid webhook signature', status: 'authentication_error' },
        { status: 401 }
      );
    }

    // 2. Parse payload
    const parsed = parseFapshiWebhook(rawBody);
    if (!parsed.eventType) {
      return NextResponse.json(
        { error: 'Invalid webhook payload: missing eventType', status: 'parse_error' },
        { status: 400 }
      );
    }

    const { eventType, providerTransactionId, externalReference, amount, currency, status } = parsed;

    if (!externalReference) {
      return NextResponse.json(
        { error: 'Missing external reference', status: 'validation_error' },
        { status: 400 }
      );
    }

    // 3. Locate payment intent
    const db = getDb();
    const prRef = db.collection('payment_intents').doc(externalReference);
    const prSnap = await prRef.get();

    if (!prSnap.exists) {
      console.warn('[Payments Webhook] Received webhook for unknown payment intent:', externalReference);
      return NextResponse.json(
        { status: 'unknown_intent', message: 'Payment intent not found, but webhook was authenticated' },
        { status: 200 }
      );
    }

    const pi = prSnap.data()!;

    // Idempotency check
    if (pi.status === 'succeeded' || pi.status === 'failed') {
      console.log('[Payments Webhook] Idempotent replay — payment already', pi.status);
      return NextResponse.json(
        { status: pi.status, reference: externalReference, message: 'Already processed' },
        { status: 200 }
      );
    }

    // 4. Verify amounts/references
    const webhookAmount = amount ? Math.round(amount) : 0;
    const expectedGrossAmount = pi.gross_amount_minor || 0;
    const amountTolerance = 1;
    if (Math.abs(webhookAmount - expectedGrossAmount) > amountTolerance && webhookAmount !== expectedGrossAmount) {
      return NextResponse.json(
        { error: 'Amount mismatch in webhook', status: 'amount_mismatch' },
        { status: 400 }
      );
    }

    // 5. Update payment intent state
    const newStatus = status === 'succeeded' || !status ? 'succeeded' : status;
    await prRef.update({
      status: newStatus as any,
      providerTransactionId: providerTransactionId || pi.provider_transaction_id,
      updatedAt: new Date(),
    });

    // 6. Non-blocking financial email notification (Email failure must NEVER rollback payment)
    try {
      await processPaymentNotifications(
        pi.user_id,
        undefined,
        'collection',
        newStatus === 'succeeded' ? 'succeeded' : 'failed',
        externalReference,
        amount,
        {
          currency: currency || 'XAF',
          fee: pi.eatalyft_fee_minor,
          totalPaid: pi.gross_amount_minor,
          service: pi.service,
        }
      );
    } catch (notifyErr) {
      console.error('[Payments Webhook] Notification dispatch failed (non-blocking):', (notifyErr as Error).message);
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