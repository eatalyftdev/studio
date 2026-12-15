/**
 * POST /api/admin/giftcards/[id]/decline — wallet_operator/admin only.
 * Marks a pending redemption declined (auditable via `reviewedBy`); an
 * already-approved redemption can never be declined after payout.
 */
import { NextRequest, NextResponse } from 'next/server';
import { declineGiftCardRedemption, GiftcardError } from '@/lib/giftcards/service';
import { requireGiftcardOperator } from '../../_shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const operator = await requireGiftcardOperator(request);
  if ('error' in operator) return operator.error;

  const { id } = await params;
  try {
    const redemption = await declineGiftCardRedemption(decodeURIComponent(id), operator.uid);
    return NextResponse.json(
      {
        success: true,
        redemptionId: redemption.id,
        status: redemption.status,
        reviewedBy: redemption.reviewedBy,
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch (err) {
    if (err instanceof GiftcardError) {
      return NextResponse.json(
        { success: false, error: err.code, message: err.message },
        { status: ERROR_STATUS[err.code] },
      );
    }
    return NextResponse.json(
      { success: false, error: 'DECLINE_FAILED', message: 'Could not decline this redemption.' },
      { status: 500 },
    );
  }
}
