/**
 * GET /api/boxo/service-orders/[id]
 *
 * Fetch a ServiceOrder by id. Authenticated as the order owner.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getServiceOrder, serviceOrderDeps } from '@/lib/boxo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAuth(async (request: NextRequest, decoded: { uid: string }, context: { params: Promise<{ id: string }> }): Promise<NextResponse> => {
  const uid = decoded.uid;
  const { id } = await context.params;

  const order = await getServiceOrder(serviceOrderDeps().store, id);
  if (!order) return NextResponse.json({ error: 'ORDER_NOT_FOUND' }, { status: 404 });
  if (order.uid !== uid) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });

  return NextResponse.json({ ok: true, order });
});
