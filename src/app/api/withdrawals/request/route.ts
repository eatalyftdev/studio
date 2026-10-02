export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { requestWithdrawal } from '@/lib/withdrawals/service';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  amountMinor: z.number().int().positive(),
  destinationNumber: z.string().trim().min(9).max(16),
  network: z.enum(['mtn', 'orange']),
  pin: z.string().trim().min(4).max(6),
});

/**
 * POST /api/withdrawals/request — wallet → MoMo/Orange Money.
 *
 * Gates: Firebase auth, KYC VERIFIED, transaction PIN (3 wrong → 5h IP
 * block), min/max, balance. Funds move wallet → hold; under the
 * auto-approve threshold the Notch transfer starts immediately, otherwise
 * the request waits in pending_approval. 5/min/IP.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/withdrawals/request', 5, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'INVALID_INPUT' }, { status: 400 });
  }

  try {
    const out = await requestWithdrawal({
      callerUid: auth.decoded.uid,
      amountMinor: parsed.data.amountMinor,
      destinationNumber: parsed.data.destinationNumber,
      network: parsed.data.network,
      pin: parsed.data.pin,
      ip,
    });
    return NextResponse.json(out);
  } catch (err) {
    const status = (err as { status?: number }).status ?? 500;
    const code = (err as { code?: string }).code;
    const message = err instanceof Error ? err.message : 'Withdrawal failed.';
    logger.error('withdrawal request failed', { userId: auth.decoded.uid, extra: { err: message } });
    return NextResponse.json(
      { error: code ?? (status === 500 ? 'INTERNAL_ERROR' : 'WITHDRAWAL_FAILED'), message },
      { status }
    );
  }
}
