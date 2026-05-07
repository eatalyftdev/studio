import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { withAuth } from '@/lib/api-auth';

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
      const status =
        rawStatus === 'SUCCESS' ? 'success' :
        rawStatus === 'FAILED'  ? 'failed'  :
        rawStatus === 'PROCESSING' ? 'processing' : 'pending';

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

    return NextResponse.json({
      reference,
      status: txData.status ?? 'pending',
      amount: txData.amount ?? 0,
      fee: txData.fee ?? 0,
      operator: txData.method ?? null,
      gatewayTrxId: txData.gatewayTrxId ?? null,
      updatedAt: txData.updatedAt?.toDate?.()?.toISOString() ?? null,
      source: 'transaction',
    });
  } catch (err) {
    console.error('[Tx Status] Error:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
});
