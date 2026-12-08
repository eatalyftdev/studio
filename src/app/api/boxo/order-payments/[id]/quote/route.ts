import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { FirestoreBoxoOrderStore } from '@/lib/boxo/boxo.order.store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  if (!id || id.length > 180) {
    return NextResponse.json({ error: 'INVALID_ORDER_PAYMENT_ID' }, { status: 400 });
  }

  try {
    const store = new FirestoreBoxoOrderStore();
    const payment = await store.getOrderPayment(id);
    if (!payment) return NextResponse.json({ error: 'ORDER_PAYMENT_NOT_FOUND' }, { status: 404 });
    if (payment.hostappUserId !== auth.decoded.uid) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    const snapshot = payment.pricingSnapshot;
    return NextResponse.json({
      success: true,
      orderPaymentId: payment.id,
      currency: payment.currency,
      originalBoxoAmount: payment.amount,
      serviceMarkupAmount: snapshot?.serviceMarkupAmount ?? 0,
      serviceMarkupPercent: snapshot?.serviceMarkupPercent ?? 0,
      platformFeeAmount: snapshot?.platformFeeAmount ?? 0,
      platformFeePercent: snapshot?.platformFeePercent ?? 0,
      totalFeeAmount: snapshot?.totalFeeAmount ?? 0,
      totalFeePercent: snapshot?.totalFeePercent ?? 0,
      customerTotal: payment.customerAmount ?? payment.amount,
      pricingVersion: snapshot?.pricingVersion ?? null,
      status: payment.status,
    });
  } catch {
    return NextResponse.json({ error: 'ORDER_PAYMENT_QUOTE_UNAVAILABLE' }, { status: 503 });
  }
}
