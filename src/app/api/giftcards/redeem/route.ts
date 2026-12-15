/**
 * POST /api/giftcards/redeem — Submit a gift card for XAF wallet credit.
 *
 * Authenticated (Firebase ID token). The raw code is never stored: the
 * redemption id is `sha256(brand|normalizedCode)`. A strict-20s FX buy quote
 * (spread + volatility buffer) locks the quoted XAF amount pending operator
 * review (`POST /api/admin/giftcards/[id]/approve`).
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
  currency: z.string().length(3).default('USD'),
  faceValueMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

const ERROR_STATUS: Record<GiftcardError['code'], number> = {
  REDEMPTION_EXISTS: 409,
  NOT_FOUND: 404,
  ALREADY_DECLINED: 409,
  ALREADY_APPROVED: 409,
  RATE_UNAVAILABLE: 503,
  BELOW_MINIMUM: 422,
  UNKNOWN_CURRENCY: 400,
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
      { success: false, error: 'INVALID_BODY', message: 'Expected { brand, code, currency?, faceValueMinor }.' },
      { status: 400 },
    );
  }

  try {
    const redemption = await createGiftCardRedemption({
      uid: auth.decoded.uid,
      brand: body.brand,
      code: body.code,
      currency: body.currency,
      faceValueMinor: body.faceValueMinor,
    });
    return NextResponse.json(
      {
        success: true,
        redemption: {
          id: redemption.id,
          brand: redemption.brand,
          currency: redemption.currency,
          faceValueMinor: redemption.faceValueMinor,
          quotedXafMinor: redemption.quotedXafMinor,
          rateUsed: redemption.rateUsed,
          spreadPercent: redemption.spreadPercent,
          volatilityBufferPercent: redemption.volatilityBufferPercent,
          status: redemption.status,
          expiresAt: redemption.expiresAt,
        },
      },
      { status: 201, headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (err) {
    if (err instanceof GiftcardError) {
      return NextResponse.json(
        { success: false, error: err.code, message: err.message },
        { status: ERROR_STATUS[err.code] },
      );
    }
    return NextResponse.json(
      { success: false, error: 'REDEEM_FAILED', message: 'Could not submit this gift card.' },
      { status: 500 },
    );
  }
}
