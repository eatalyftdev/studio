/**
 * EataLyft PayCore — Provider Status Verification
 * Implements provider status lookup for pending payments and withdrawals.
 * Per SPEC #13: Do not rely exclusively on webhooks.
 * Use this for:
 *   - pending payments
 *   - pending withdrawals
 *   - reconciliation
 *   - recovery after webhook failure
 */

import { getDb } from '@/ai/firebase';
import { fapshiProvider } from '@/lib/payments/providers/fapshi-provider.impl';
import { logServerError } from '@/lib/error-logger';

/**
 * Get payout status from Fapshi provider.
 * Used for:
 * - pending withdrawals
 * - reconciliation
 * - recovery after webhook failure
 * 
 * @param providerTransactionId - The Fapshi provider transaction ID
 * @returns Status object with reference, status, and provider transaction ID
 */
export async function getPayoutStatus(providerTransactionId: string) {
  try {
    // Use the Fapshi disbursements client to check status
    const result = await fapshiProvider.get_payment_status(providerTransactionId);

    return {
      reference: result.reference,
      status: result.status,
      providerTransactionId: result.providerTransactionId,
      raw: result.raw,
    };
  } catch (error) {
    logServerError({ title: 'get_payout_status', userMessage: (error as Error).message, rawError: (error as Error).message, extra: { providerTransactionId } });
    return {
      reference: providerTransactionId,
      status: 'ERROR',
      providerTransactionId: null,
      raw: { error: (error as Error).message },
    };
  }
}

/**
 * Get payment status from Fapshi provider.
 * Used for:
 * - pending collections/deposits
 * - reconciliation
 * - recovery after webhook failure
 * 
 * @param providerTransactionId - The Fapshi provider transaction ID
 * @returns Status object with reference, status, and provider transaction ID
 */
export async function getPaymentStatus(providerTransactionId: string) {
  try {
    // Use the Fapshi collections client to check status
    const result = await fapshiProvider.get_payment_status(providerTransactionId);

    return {
      reference: result.reference,
      status: result.status,
      providerTransactionId: result.providerTransactionId,
      raw: result.raw,
    };
  } catch (error) {
    logServerError({ title: 'get_payment_status', userMessage: (error as Error).message, rawError: (error as Error).message, extra: { providerTransactionId } });
    return {
      reference: providerTransactionId,
      status: 'ERROR',
      providerTransactionId: null,
      raw: { error: (error as Error).message },
    };
  }
}

/**
 * Check multiple payout statuses in parallel.
 * Useful for recovery after webhook failure.
 * 
 * @param providerTransactionIds - Array of Fapshi provider transaction IDs
 * @returns Array of status objects
 */
export async function getMultiplePayoutStatuses(providerTransactionIds: string[]) {
  try {
    const results = await Promise.allSettled(
      providerTransactionIds.map(id => getPayoutStatus(id))
    );

    return results.map((result, index) => {
      if (result.status === 'fulfilled') {
        return result.value;
      }
      return {
        reference: providerTransactionIds[index],
        status: 'ERROR',
        providerTransactionId: providerTransactionIds[index],
        raw: { error: (result as { error?: { message?: string } }).error?.message },
      };
    });
  } catch (error) {
    logServerError({ title: 'get_multiple_payout_statuses', userMessage: (error as Error).message, rawError: (error as Error).message });
    return providerTransactionIds.map(id => ({
      reference: id,
      status: 'ERROR',
      providerTransactionId: id,
      raw: { error: (error as Error).message },
    }));
  }
}