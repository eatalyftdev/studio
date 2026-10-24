/**
 * GET|POST /api/integrations/boxo/order-payments/status
 *
 * Boxo "Get order payment status URL". The platform polls this to learn the
 * final status of an order payment. Body/query: { app_id, client_id,
 * order_payment_id }. Unknown ids return `error_code: ORDER_NOT_FOUND` in a 200.
 *
 * Registered in the Boxo dashboard as the host get-order-payment-status endpoint.
 */
import { NextRequest, NextResponse } from 'next/server';
import {
  boxoHostPaymentStatusSchema,
  FirestoreBoxoOrderStore,
  getOrderPaymentStatus,
} from '@/lib/boxo';
import { authenticatePlatform, boxoErrorResponse, readJsonBody } from '../../_shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = authenticatePlatform(request);
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  return handle(body.data);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = authenticatePlatform(request);
  if (!auth.ok) return auth.response;

  const q = request.nextUrl.searchParams;
  return handle({
    app_id: q.get('app_id'),
    client_id: q.get('client_id'),
    order_payment_id: q.get('order_payment_id'),
  });
}

async function handle(raw: unknown): Promise<NextResponse> {
  const parsed = boxoHostPaymentStatusSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error_code: 'INVALID_ORDER_DATA' }, { status: 200 });
  }
  try {
    const store = new FirestoreBoxoOrderStore();
    const result = await getOrderPaymentStatus(store, parsed.data);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return boxoErrorResponse(err);
  }
}
