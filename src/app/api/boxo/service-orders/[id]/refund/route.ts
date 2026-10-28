/**
 * POST /api/boxo/service-orders/[id]/refund
 *
 * Refund a paid ServiceOrder (paid → refunded). Authenticated as the order
 * owner. The actual wallet credit is handled by the refund webhook path;
 * this route only transitions the order state.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { refundServiceOrder, serviceOrderDeps } from '@/lib/boxo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withAuth(async (request: NextRequest, decoded: { uid: string }, context: { params: Promise<{ id: string }> }): Promise<NextResponse> => {
  const uid = decoded.uid;
  const { id } = await context.params;

  try {
    const order = await refundServiceOrder(serviceOrderDeps(), id, uid);
    return NextResponse.json({ ok: true, orderId: order.id, status: order.status, version: order.version });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message.includes('ORDER_NOT_FOUND')) return NextResponse.json({ error: 'ORDER_NOT_FOUND' }, { status: 404 });
      if (err.message.includes('FORBIDDEN')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      if (err.message.includes('ORDER_NOT_PAID')) return NextResponse.json({ error: 'ORDER_NOT_PAID' }, { status: 409 });
    }
    return NextResponse.json({ error: 'REFUND_FAILED' }, { status: 500 });
  }
});
