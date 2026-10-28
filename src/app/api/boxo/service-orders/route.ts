/**
 * POST /api/boxo/service-orders
 *
 * Create a unified ServiceOrder for any purchasable service (bus, hotel,
 * handyman, nanny, eSIM, bill payment, gift card, game purchases). The order
 * starts in `created` and advances to `pending_payment`; payment is initiated
 * separately via POST /api/boxo/service-orders/[id]/pay.
 *
 * Authenticated as the EataLyft customer. Boxo is not involved here — this is
 * EataLyft's own payment system (Part D).
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api-auth';
import { createServiceOrder, serviceOrderDeps } from '@/lib/boxo';
import type { ServiceOrderInput } from '@/lib/boxo/service-order';
import type { ServiceType } from '@/lib/boxo/service-order';

const BodySchema = z.object({
  serviceType: z.enum(['bus', 'hotel', 'handyman', 'nanny', 'esim', 'giftcard', 'billpay', 'game']),
  amountMinor: z.number().int().nonnegative().max(10_000_000), // cap 10M XAF
  currency: z.string().min(1).max(10).default('XAF'),
  externalReference: z.string().trim().max(250).optional(),
  items: z.array(z.object({
    sku: z.string().optional(),
    name: z.string().optional(),
    quantity: z.number().int().positive().optional(),
    unitAmountMinor: z.number().nonnegative().optional(),
    amountMinor: z.number().nonnegative().optional(),
  })).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withAuth(async (request: NextRequest, decoded: { uid: string }): Promise<NextResponse> => {
  const uid = decoded.uid;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const input: ServiceOrderInput = {
    userId: uid,
    serviceType: parsed.data.serviceType as ServiceType,
    amountMinor: parsed.data.amountMinor,
    amount: parsed.data.amountMinor,
    currency: parsed.data.currency,
    externalReference: parsed.data.externalReference ?? undefined,
    items: parsed.data.items,
    metadata: parsed.data.metadata,
  };

  try {
    const order = await createServiceOrder(serviceOrderDeps(), input, uid);
    return NextResponse.json({
      ok: true,
      orderId: order.id,
      status: order.status,
      version: order.version,
      amountMinor: order.amountMinor,
      currency: order.currency,
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('ORDER_ALREADY_EXISTS')) {
      return NextResponse.json({ error: 'ORDER_ALREADY_EXISTS' }, { status: 409 });
    }
    return NextResponse.json({ error: 'ORDER_CREATE_FAILED' }, { status: 500 });
  }
});

