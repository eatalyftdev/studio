/**
 * POST /api/boxo/service-orders/[id]/pay
 *
 * Initiate payment for a ServiceOrder through the canonical
 * /api/payments/initiate node. Links the trxID as the order's paymentOrderId.
 * Authenticated as the order owner.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { initiateServiceOrderPayment, serviceOrderDeps } from '@/lib/boxo';

const BodySchema = z.object({
  method: z.enum(['WALLET', 'MTN', 'ORANGE', 'CARD']),
  phone: z.string().trim().min(1).max(50).optional(),
});

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withAuth(async (request: NextRequest, decoded: { uid: string }, context: { params: Promise<{ id: string }> }): Promise<NextResponse> => {
  const uid = decoded.uid;
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  try {
    const result = await initiateServiceOrderPayment(
      serviceOrderDeps(),
      id,
      uid,
      parsed.data.method,
      parsed.data.phone,
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message.includes('ORDER_NOT_FOUND')) return NextResponse.json({ error: 'ORDER_NOT_FOUND' }, { status: 404 });
      if (err.message.includes('FORBIDDEN')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      if (err.message.includes('ORDER_NOT_PAYABLE')) return NextResponse.json({ error: 'ORDER_NOT_PAYABLE' }, { status: 409 });
      if (err.message.includes('ORDER_TERMINAL')) return NextResponse.json({ error: 'ORDER_TERMINAL' }, { status: 409 });
      if (err.message.includes('PAYMENT_INITIATE_FAILED')) return NextResponse.json({ error: 'PAYMENT_FAILED' }, { status: 502 });
    }
    return NextResponse.json({ error: 'PAYMENT_INITIATE_FAILED' }, { status: 500 });
  }
});
