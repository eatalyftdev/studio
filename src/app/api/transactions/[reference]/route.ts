import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { withAuth } from '@/lib/api-auth';
import { normalizePaymentStatus } from '@/lib/payment-status';
import { checkTransaction } from '@/lib/mesomb-client';
import { syncPaymentFinal } from '@/lib/payment-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/transactions/:reference
 *
 * Polling endpoint: returns the current state of a transaction from Firestore.
 * Used by the frontend as a fallback when the real-time Firestore listener
 * is unavailable (tab backgrounded, network hiccup, etc.).
 *
 * Status values returned:
 *   pending    — created, not yet dispatched
 *   processing — dispatched to MeSomb, awaiting USSD confirmation
 *   success    — webhook confirmed SUCCESSFUL
 *   failed     — webhook confirmed FAILED or microservice rejected
 *
 * The caller owns this transaction (uid check enforced).
 */
export const GET = withAuth(async (request: NextRequest, decoded) => {
  const url = new URL(request.url);
  const segments = url.pathname.split('/');
  const reference = decodeURIComponent(segments[segments.length - 1]);

  if (!reference) {
    return NextResponse.json({ error: 'Missing reference' }, { status: 400 });
  }

  try {
    const db = getDb();

    // Primary source: top-level transactions collection
    const txRef = db.collection('transactions').doc(reference);
    const txSnap = await txRef.get();

    if (!txSnap.exists) {
      // Fallback: check payment_requests (might not have a tx record yet)
      const prRef = db.collection('payment_requests').doc(reference);
      const prSnap = await prRef.get();

      if (!prSnap.exists) {
        return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
      }

      const prData = prSnap.data()!;

      // Ownership check
      if (prData.userId !== decoded.uid) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      // Normalize payment_request status → transaction status
      const rawStatus = (prData.status || 'PENDING').toUpperCase();
      const status = normalizePaymentStatus(rawStatus);

      return NextResponse.json({
        reference,
        status,
        amount: prData.amount ?? 0,
        source: 'payment_request',
      });
    }

    const txData = txSnap.data()!;

    // Ownership check
    if (txData.userId !== decoded.uid) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let status = normalizePaymentStatus(txData.status ?? 'PENDING');
    let gatewayTrxId = txData.gatewayTrxId ?? null;

    // Webhooks remain authoritative for successful payments because wallet
    // crediting must happen exactly once. For failed/cancelled outcomes, the
    // gateway status endpoint is a safe reconciliation fallback when a webhook
    // is delayed or lost: no funds are credited, but all UI readers converge.
    if (status === 'processing') {
      const gatewayResult = await checkTransaction(reference);
      const gatewayStatus = normalizePaymentStatus(
        gatewayResult.status,
        gatewayResult.event_type || gatewayResult.eventType || gatewayResult.type
      );

      if (gatewayStatus === 'failed') {
        status = 'failed';
        gatewayTrxId = gatewayResult.transactionId || gatewayResult.fin_trx_id || gatewayResult.pk || gatewayTrxId;
        const terminalUpdate = {
          status: 'failed',
          gatewayTrxId,
          gatewayStatus: gatewayResult.status ?? null,
          updatedAt: new Date(),
          completedAt: new Date(),
        };

        await txRef.set(terminalUpdate, { merge: true });
        await db.collection('users').doc(txData.userId).collection('transactions').doc(reference).set(terminalUpdate, { merge: true });
        if (txData.paymentRequestId) {
          await db.collection('payment_requests').doc(txData.paymentRequestId).set({
            status: 'FAILED',
            failureCode: gatewayResult.status ?? 'PAYMENT_FAILED',
            updatedAt: new Date(),
            completedAt: new Date(),
          }, { merge: true });
        }

        await syncPaymentFinal({
          firebaseRef: reference,
          userId: txData.userId,
          serviceType: txData.serviceType,
          serviceId: txData.serviceId ?? null,
          amountXaf: txData.amount,
          provider: txData.method,
          providerRef: gatewayTrxId,
          status: 'failed',
          metadata: { reconciledBy: 'transaction-status-poll', gatewayStatus: gatewayResult.status ?? null },
        });
      }
    }

    return NextResponse.json({
      reference,
      status,
      amount: txData.amount ?? 0,
      fee: txData.fee ?? 0,
      operator: txData.method ?? null,
      gatewayTrxId,
      updatedAt: txData.updatedAt?.toDate?.()?.toISOString() ?? null,
      source: 'transaction',
    });
  } catch (err) {
    console.error('[Tx Status] Error:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
});
