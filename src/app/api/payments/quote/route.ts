import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { withAuth } from '@/lib/api-auth';
import { protocolFeeFor, totalFor } from '@/lib/payments/fees';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/payments/quote?paymentRequestId=…
 *
 * Server-authoritative pre-payment quote. The PaymentSheet renders fee and
 * total EXCLUSIVELY from this response — the 2% rule lives in
 * `src/lib/payments/fees.ts` and is never hardcoded in UI code.
 */
export const GET = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const paymentRequestId = new URL(request.url).searchParams.get('paymentRequestId') || '';
  if (!paymentRequestId) {
    return NextResponse.json({ error: 'MISSING_REQUEST_ID' }, { status: 400 });
  }
  try {
    const db = getDb();
    const snap = await db.collection('payment_requests').doc(paymentRequestId).get();
    if (!snap.exists) {
      return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    }
    const data = snap.data()!;
    if (data.userId !== decoded.uid) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }
    if (data.status === 'SUCCESS') {
      return NextResponse.json({ error: 'ALREADY_PAID' }, { status: 409 });
    }
    const amount = Math.max(0, Math.floor(Number(data.amount) || 0));
    return NextResponse.json({
      paymentRequestId,
      amount,
      fee: protocolFeeFor(amount),
      total: totalFor(amount),
      currency: 'XAF',
    });
  } catch (error) {
    console.error('[Payments] quote failed:', (error as Error).message);
    return NextResponse.json({ error: 'QUOTE_FAILED' }, { status: 500 });
  }
}, { rateLimitConfig: { max: 30, windowMs: 60_000 } });
