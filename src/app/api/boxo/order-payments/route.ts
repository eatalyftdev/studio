/**
 * POST /api/integrations/boxo/order-payments
 *
 * Boxo "Create order payment URL". The platform calls this when the miniapp
 * starts a checkout. We resolve the trusted EataLyft order intent, re-derive the
 * amount/currency, persist an `in_process` order payment, and return its id.
 *
 * Registered in the Boxo dashboard as the host create-order-payment endpoint.
 */
import { NextRequest, NextResponse } from 'next/server';
import {
  boxoHostCreateOrderPaymentSchema,
  createOrderPayment,
  FirestoreBoxoOrderStore,
} from '@/lib/boxo';
import { logger } from '@/lib/server-logger';
import { loadServicePricingPolicy } from '@/lib/pricing/service-pricing-store';
import { authenticatePlatform, boxoErrorResponse, readJsonBody } from '../_shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = authenticatePlatform(request);
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = boxoHostCreateOrderPaymentSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error_code: 'INVALID_ORDER_DATA' }, { status: 200 });
  }

  try {
    const store = new FirestoreBoxoOrderStore();
    const pricingPolicy = await loadServicePricingPolicy();
    const result = await createOrderPayment({ store, pricingPolicy }, parsed.data, auth.caller);
    if (result.body.error_code) {
      logger.warn('[boxo] create-order-payment rejected', {
        extra: { errorCode: result.body.error_code, appId: parsed.data.app_id },
      });
    }
    return NextResponse.json(result.body, { status: result.httpStatus });
  } catch (err) {
    return boxoErrorResponse(err);
  }
}
