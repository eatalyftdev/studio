/**
 * POST /api/admin/giftcards/[id]/approve — wallet_operator/admin only.
 * Fallback for the automated Boxo webhook settlement: verifies the treasury,
 * claims `gc_payout_{id}` and credits the customer's selected payout currency
 * (XAF base wallet or `wallets/{uid}/balances/{currency}`), so retries can
 * never double-pay. An expired 20s quote is refreshed and returned as
 * `409 QUOTE_EXPIRED` + `newQuote` (platform margin preserved).
 */
import { NextRequest, NextResponse } from 'next/server';
import { approveGiftCardRedemption, GiftcardError } from '@/lib/giftcards/service';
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
    const { redemption, credit } = await approveGiftCardRedemption(
      decodeURIComponent(id),
      operator.uid,
    );
    return NextResponse.json(
      {
        success: true,
        redemptionId: redemption.id,
        status: redemption.status,
        reviewedBy: redemption.reviewedBy,
        idempotencyKey: redemption.idempotencyKey,
        txId: credit.txId,
        replayed: credit.replayed,
        creditedMinor: redemption.netPayoutMinor,
        payoutCurrency: redemption.payoutCurrency,
        creditedXafMinor: redemption.quotedXafMinor,
        balanceAfterMinor: credit.balanceAfterMinor,
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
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
    const code = err instanceof Error ? err.message : 'APPROVE_FAILED';
    const status = code === 'INSUFFICIENT_FUNDS' ? 422 : code === 'WALLET_NOT_FOUND' ? 404 : 500;
    return NextResponse.json(
      { success: false, error: code, message: 'Could not approve this redemption.' },
      { status },
    );
  }
}
