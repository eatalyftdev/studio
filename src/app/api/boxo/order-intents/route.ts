/**
 * POST /api/integrations/boxo/order-intents
 *
 * Called by the EataLyft miniapp backend (or the miniapp itself) BEFORE it asks
 * Boxo to create a payment. Registers the trusted amount/currency for a
 * `miniappOrderId` so the host re-derives them at create-order-payment time
 * instead of trusting the platform. Authenticated as the EataLyft user.
 */
import { NextRequest, NextResponse } from 'next/server';
import { boxoOrderDeps, boxoOrderIntentSchema, BoxoError, createOrderIntent } from '@/lib/boxo';
import { getClientIp, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const token = await verifyToken(request);
  if ('error' in token) return token.error;
  const uid = token.decoded.uid;

  const { allowed, resetAt } = serverRateLimit(getClientIp(request), '/api/integrations/boxo/intents', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error_code: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = boxoOrderIntentSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error_code: 'INVALID_BODY' }, { status: 400 });

  try {
    const intent = await createOrderIntent(boxoOrderDeps().store, parsed.data, uid);
    return NextResponse.json({
      success: true,
      miniappOrderId: intent.miniappOrderId,
      amount: intent.amount,
      currency: intent.currency,
      status: intent.status,
    });
  } catch (err) {
    if (err instanceof BoxoError) {
      return NextResponse.json({ error_code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error_code: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
