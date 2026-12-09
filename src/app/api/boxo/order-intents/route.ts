/**
 * POST /api/integrations/boxo/order-intents
 *
 * Optional pre-registration endpoint for first-party EataLyft miniapps. Boxo's
 * documented direct checkout flow can also create a validated host intent when
 * this endpoint has not been called. Authenticated as the EataLyft user.
 */
import { NextRequest, NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery } from '@/lib/db/mysql';
import { boxoOrderDeps, boxoOrderIntentSchema, BoxoError, createOrderIntent } from '@/lib/boxo';
import { getClientIp, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const token = await verifyToken(request);
  if ('error' in token) return token.error;
  const uid = token.decoded.uid;
  const users = await dbQuery<(RowDataPacket & { uid: string })[]>(
    "SELECT uid FROM users WHERE uid=? AND status='active' LIMIT 1",
    [uid],
  );
  if (!users.length) return NextResponse.json({ error_code: 'USER_NOT_FOUND' }, { status: 404 });

  const { allowed, resetAt } = serverRateLimit(getClientIp(request), '/api/boxo/order-intents', 30, 60_000);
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
