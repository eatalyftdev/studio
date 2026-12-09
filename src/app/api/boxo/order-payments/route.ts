/**
 * POST /api/boxo/order-payments
 *
 * Boxo "Create order payment URL". The platform calls this when the miniapp
 * starts a checkout. We validate the registered app and active user, reuse or create a trusted
 * amount/currency, persist an `in_process` order payment, and return its id.
 *
 * Registered in the Boxo dashboard as the host create-order-payment endpoint.
 */
import { NextRequest, NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery } from '@/lib/db/mysql';
import {
  boxoHostCreateOrderPaymentSchema,
  createOrderPayment,
  MariaDbBoxoOrderStore,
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
    const store = new MariaDbBoxoOrderStore();
    const pricingPolicy = await loadServicePricingPolicy();
    const result = await createOrderPayment({
      store,
      pricingPolicy,
      // Boxo's hostapp_user_id/X-User-ID must map to an active MariaDB
      // identity. Firebase claims or client-supplied profile data are not used.
      verifyUserId: async (uid: string) => {
        const users = await dbQuery<(RowDataPacket & { uid: string })[]>(
          "SELECT uid FROM users WHERE uid=? AND status='active' LIMIT 1",
          [uid],
        );
        return users.length === 1;
      },
    }, parsed.data, auth.caller);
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
