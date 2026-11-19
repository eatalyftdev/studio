// ─── Boxo refunds ──────────────────────────────────────────────────────────
// Refund = payout back to the user. Fapshi has no refund endpoint, so we use
// create_payout. Per the Fapshi migration notes: refund is a payout, not a
// refund API call. Retry with backoff; alert admin on persistent failure.

import { logger } from '@/lib/server-logger';
import { fapshiProvider } from '@/lib/payments/providers/fapshi-provider';
import type { TransferInstruction } from '@/lib/payments/types';

export interface RefundBoxoOrderInput {
  orderPaymentId: string;
  userId: string;
  amount: number | string;
  currency?: string;
  reason: string;
}

export interface RefundBoxoOrderResult {
  ok: boolean;
  payoutId?: string;
  error?: string;
}

/**
 * Resolve a user's phone number from their profile. Fapshi payouts need an
 * E.164 handset; the Boxo order stores the hostapp user id, not the handset.
 */
async function resolveRecipientPhone(userId: string): Promise<string | null> {
  try {
    const { resolveTrustedUserProfile } = await import('@/lib/email/user-resolver');
    const user = await resolveTrustedUserProfile(userId);
    if (user?.phone) return user.phone;
  } catch (err) {
    logger.warn('[boxo/refund] phone resolution failed', { extra: { userId, error: (err as Error).message } });
  }
  return null;
}

/**
 * Refund a Boxo order by issuing a Fapshi payout back to the user.
 * Fapshi has no refund endpoint — refund is a payout (create_payout).
 * Retries up to 3 times with exponential backoff before giving up.
 */
export async function autoRefundBoxoOrder(
  input: RefundBoxoOrderInput,
): Promise<RefundBoxoOrderResult> {
  const { orderPaymentId, userId, amount, currency = 'XAF', reason } = input;

  const recipientPhone = await resolveRecipientPhone(userId);
  if (!recipientPhone) {
    return { ok: false, error: `Could not resolve phone for user ${userId}` };
  }

  const instruction: TransferInstruction = {
    reference: `refund_${orderPaymentId}`,
    amount: typeof amount === 'string' ? parseFloat(amount) : amount,
    currency,
    destinationNumber: recipientPhone,
    channel: 'MTN',
    recipientName: `User ${userId}`,
    description: `Refund for Boxo order ${orderPaymentId}: ${reason}`,
  };

  const delays = [1000, 4000, 12000];
  let lastError: string | undefined;

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const payout = await fapshiProvider.initiateTransfer(instruction);

      if (payout.success && payout.providerRef) {
        logger.info('[boxo/refund] payout issued', {
          extra: { orderPaymentId, payoutId: payout.providerRef, attempt },
        });
        return { ok: true, payoutId: payout.providerRef };
      }

      lastError = payout.error || 'Payout returned non-success';
      logger.warn('[boxo/refund] payout attempt failed', {
        extra: { orderPaymentId, attempt, error: lastError },
      });
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      logger.warn('[boxo/refund] payout attempt threw', {
        extra: { orderPaymentId, attempt, error: lastError },
      });
    }

    if (attempt < delays.length) {
      await new Promise((r) => setTimeout(r, delays[attempt]));
    }
  }

  logger.error('[boxo/refund] all payout attempts failed', {
    extra: { orderPaymentId, error: lastError },
  });

  return { ok: false, error: lastError };
}