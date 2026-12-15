import { NextRequest, NextResponse } from 'next/server';
import { verifyBoxoSignature, BOXO_WEBHOOK_SECRET } from '@/lib/boxo/signing';
import { handleGiftCardWebhookEvent, GiftcardError } from '@/lib/giftcards/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/webhooks/giftcards — Boxo gift-card settlement intake.
 *
 * Fail-closed: requires `BOXO_WEBHOOK_SECRET` and a valid HMAC-SHA256
 * signature over the raw body (`x-boxo-signature` header). Valid/approved
 * events settle the redemption through the same treasury-checked,
 * idempotent payout path as admin approval (`gc_payout_{id}`); already-used
 * / invalid events mark the card blocked so it can never be redeemed again.
 * Retryable failures (expired quote, insufficient treasury) return 409 so
 * Boxo retries; terminal states return 200 to stop retry storms.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const rawBody = await request.text().catch(() => '');

  if (!BOXO_WEBHOOK_SECRET) {
    return NextResponse.json(
      { received: false, error: 'WEBHOOK_NOT_CONFIGURED' },
      { status: 503 },
    );
  }

  const signature =
    request.headers.get('x-boxo-signature') ||
    request.headers.get('boxo-signature') ||
    request.headers.get('x-signature') ||
    request.headers.get('signature') ||
    '';

  let valid = false;
  try {
    valid = verifyBoxoSignature(rawBody, signature);
  } catch {
    valid = false;
  }
  if (!valid) {
    return NextResponse.json({ received: false, error: 'INVALID_SIGNATURE' }, { status: 401 });
  }

  let payload: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(rawBody) as unknown;
    if (parsed && typeof parsed === 'object') payload = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ received: true, ignored: true });
  }

  try {
    const outcome = await handleGiftCardWebhookEvent(payload);
    return NextResponse.json({ received: true, outcome });
  } catch (err) {
    if (err instanceof GiftcardError) {
      const retryable = err.code === 'QUOTE_EXPIRED' || err.code === 'INSUFFICIENT_TREASURY';
      return NextResponse.json(
        {
          received: !retryable,
          error: err.code,
          message: err.message,
          ...(err.newQuote ? { newQuote: err.newQuote } : {}),
        },
        { status: retryable ? 409 : 200 },
      );
    }
    console.warn(
      '[webhooks/giftcards] settlement failed:',
      err instanceof Error ? err.message : err,
    );
    return NextResponse.json(
      { received: false, error: 'SETTLEMENT_FAILED' },
      { status: 502 },
    );
  }
}
