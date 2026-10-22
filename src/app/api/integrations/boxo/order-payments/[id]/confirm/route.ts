/**
 * POST /api/integrations/boxo/order-payments/{id}/confirm
 *
 * Host-user endpoint the native confirmation surface calls after the user
 * approves a Boxo payment. Authenticated as the EataLyft user (Firebase ID
 * token), never as the platform. Settles the wallet and notifies Boxo via
 * complete-order. Idempotent: a non-`in_process` payment is returned as-is.
 */
import { NextRequest, NextResponse } from 'next/server';
import {
  boxoConfirmSchema,
  BoxoError,
  confirmOrderPayment,
  boxoOrderDeps,
} from '@/lib/boxo';
import { getClientIp, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const token = await verifyToken(request);
  if ('error' in token) return token.error;
  const uid = token.decoded.uid;

  const { allowed, resetAt } = serverRateLimit(getClientIp(request), '/api/integrations/boxo/confirm', 20, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error_code: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = boxoConfirmSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error_code: 'INVALID_BODY' }, { status: 400 });

  try {
    const result = await confirmOrderPayment(boxoOrderDeps(), id, uid, parsed.data);
    return NextResponse.json({ success: result.status === 'paid', ...result });
  } catch (err) {
    if (err instanceof BoxoError) {
      return NextResponse.json({ error_code: err.code }, { status: err.status });
    }
    logger.error('[boxo] confirm-order-payment failed', {
      extra: { orderPaymentId: id, error: err instanceof Error ? err.message : String(err) },
    });
    return NextResponse.json({ error_code: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
