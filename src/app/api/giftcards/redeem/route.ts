/**
 * POST /api/giftcards/redeem — Submit a gift card for wallet credit.
 *
 * Authenticated (Firebase ID token). The raw code is never stored: the
 * redemption id is `sha256(brand|country|normalizedCode)`. Duplicate/used
 * cards are rejected with `409 CARD_ALREADY_REDEEMED`. A strict-20s payout
 * quote (partner cut + FX spread + volatility buffer + 1–2% platform margin
 * deducted server-side) locks the clean `netPayoutMinor` /
 * `netPayoutFormatted` in the selected payout currency (XAF/USD/EUR).
 * Settlement is automated by `POST /api/webhooks/giftcards` (Boxo) with the
 * operator approve endpoint as fallback.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, serverRateLimit, rateLimitResponse, verifyToken } from '@/lib/api-auth';
import { createGiftCardRedemption, GiftcardError } from '@/lib/giftcards/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RedeemBody = z.object({
  brand: z.string().trim().min(2).max(120),
  code: z.string().trim().min(4).max(64),
  country: z.string().trim().length(2).optional(),
  currency: z.string().length(3).default('USD'),
  faceValueMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  payoutCurrency: z.enum(['XAF', 'USD', 'EUR']).default('XAF'),
});

const ERROR_STATUS: Record<GiftcardError['code'], number> = {
  REDEMPTION_EXISTS: 409,
  CARD_ALREADY_REDEEMED: 409,
  NOT_FOUND: 404,
  ALREADY_DECLINED: 409,
  ALREADY_APPROVED: 409,
  ALREADY_USED: 409,
  RATE_UNAVAILABLE: 503,
  BELOW_MINIMUM: 422,
  UNKNOWN_CURRENCY: 400,
  UNSUPPORTED_PAYOUT_CURRENCY: 400,
  QUOTE_EXPIRED: 409,
  INSUFFICIENT_TREASURY: 409,
  DB_OFFLINE: 503,
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const limit = serverRateLimit(getClientIp(request), '/api/giftcards/redeem', 10, 60_000);
  if (!limit.allowed) return rateLimitResponse(limit.resetAt);

  let body: z.infer<typeof RedeemBody>;
  try {
    body = RedeemBody.parse(await request.json());
  } catch {
    return NextResponse.json(
      { success: false, error: 'INVALID_BODY', message: 'Expected { brand, code, currency?, faceValueMinor, payoutCurrency?, country? }.' },
      { status: 400 },
    );
  }

  try {
    const { quote } = await createGiftCardRedemption({
      uid: auth.decoded.uid,
      brand: body.brand,
      code: body.code,
      country: body.country,
      currency: body.currency,
      faceValueMinor: body.faceValueMinor,
      payoutCurrency: body.payoutCurrency,
    });
    return NextResponse.json(
      { success: true, quote },
      { status: 201, headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (err) {
    if (err instanceof GiftcardError) {
      return NextResponse.json(
        {
          success: false,
          error: err.code,
          message: err.message,
          ...(err.newQuote ? { newQuote: err.newQuote } : {}),
        },
        { status: ERROR_STATUS[err.code] },
      );
    }
    return NextResponse.json(
      { success: false, error: 'REDEEM_FAILED', message: 'Could not submit this gift card.' },
      { status: 500 },
    );
  }
}
