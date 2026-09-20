/**
 * POST /api/wallet/convert — Execute an FX conversion against a signed quote.
 *
 * Body: { quote: SignedFxQuote } — obtain via POST /api/fx/quote first.
 * The quote's HMAC signature + expiry are verified server-side and each
 * quoteId is single-use (replay-protected). Debit + credit apply atomically.
 *
 * @security Firebase Bearer token required. userId comes from verified token.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyToken, getClientIp, serverRateLimit, rateLimitResponse, handleCors } from '@/lib/api-auth';
import { KycGateError, gateResponse, requireKycTier } from '@/lib/kyc/gating';
import { convertWithQuote } from '@/lib/fx/wallets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const QuoteSchema = z.object({
  quoteId: z.string().min(8).max(128),
  from: z.string().min(3).max(3),
  to: z.string().min(3).max(3),
  amountMinor: z.number().int().positive(),
  quotedMinor: z.number().int().positive(),
  rateUsed: z.number().positive(),
  marketRate: z.number().positive(),
  spreadPercent: z.number().min(0),
  fixedFeeMinor: z.number().int().min(0),
  expiresAt: z.string().min(10),
  signature: z.string().min(16),
});

const BodySchema = z.object({ quote: QuoteSchema });

const ERROR_STATUS: Record<string, number> = {
  QUOTE_INVALID: 400,
  QUOTE_EXPIRED: 410,
  QUOTE_ALREADY_USED: 409,
  INSUFFICIENT_FUNDS: 422,
  BALANCE_FROZEN: 423,
  DB_OFFLINE: 503,
};

export async function POST(request: NextRequest) {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/wallet/convert', 20, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const userId = auth.decoded.uid;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Corps JSON invalide' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_QUOTE', message: 'Expected { quote: SignedFxQuote }.' }, { status: 400 });
  }

  try {
    // KYC gate: domestic (→XAF) needs tier 1, cross-currency counts as
    // international and needs tier 2. Enforced before signature verification.
    const q = parsed.data.quote;
    try {
      await requireKycTier({
        uid: userId,
        service: 'convert',
        amountMinor: q.amountMinor,
        currency: q.from,
        direction: 'out',
        minTierOverride: q.to.toUpperCase() === 'XAF' ? 1 : 2,
      });
    } catch (err) {
      if (err instanceof KycGateError) return gateResponse(err);
      throw err;
    }
    const result = await convertWithQuote(userId, parsed.data.quote);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    const message = (err as Error)?.message ?? 'Conversion failed.';
    return NextResponse.json(
      { error: message, message },
      { status: ERROR_STATUS[message] ?? 500 },
    );
  }
}
