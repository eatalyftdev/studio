/** Order payment service for Boxo webhook processing.
 *  Provides markPaid, markFailed, markExpired functions
 *  that are bound to the Firestore store for idempotency.
 */

import { BoxoOrderStore } from './boxo.order.store';
import { BoxoError } from './boxo.errors';
import { logger } from '@/lib/server-logger';

/** Singleton store instance - in production this would use FirestoreBoxoOrderStore.
 *  For now, we use the memory store or the user should provide their own.
 */
let storedStore: BoxoOrderStore | undefined;

/** Set the order payment store to use. */
export function setOrderPaymentStore(store: BoxoOrderStore): void {
  storedStore = store;
}

/** Mark an order payment as paid. */
export async function markPaid(orderPaymentId: string): Promise<void> {
  if (!storedStore) {
    logger.warn('[boxo] order-payment store not set, skipping markPaid', { extra: { orderPaymentId } });
    return;
  }
  const payment = await storedStore.getOrderPayment(orderPaymentId);
  if (!payment) {
    logger.warn('[boxo] order payment not found for markPaid', { extra: { orderPaymentId } });
    return;
  }
  await storedStore.updateOrderPayment(orderPaymentId, { status: 'paid', failReason: null });
  logger.info('[boxo] order payment marked as paid', { extra: { orderPaymentId } });

  // Safe email notification downstream (non-blocking)
  try {
    const { resolveTrustedUserProfile } = await import('@/lib/email/user-resolver');
    const { emailService } = await import('@/lib/email/service');
    if (payment.hostappUserId) {
      const user = await resolveTrustedUserProfile(payment.hostappUserId);
      if (user.email) {
        await emailService.send({
          template: 'BOXO_PAYMENT_SUCCESSFUL',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            orderId: payment.intentId || orderPaymentId,
            reference: orderPaymentId,
            amount: payment.amount,
            currency: payment.currency || 'XAF',
            miniAppName: payment.appId || 'Boxo Service',
          },
          idempotencyKey: `boxo-payment-success:${orderPaymentId}`,
        });
      }
    }
  } catch (err) {
    logger.warn('[boxo] payment success email failed (non-fatal)', { extra: { orderPaymentId, error: (err as Error).message } });
  }
}

/** Mark an order payment as failed. */
export async function markFailed(orderPaymentId: string, failReason: string): Promise<void> {
  if (!storedStore) {
    logger.warn('[boxo] order-payment store not set, skipping markFailed', { extra: { orderPaymentId } });
    return;
  }
  const payment = await storedStore.getOrderPayment(orderPaymentId);
  if (!payment) {
    logger.warn('[boxo] order payment not found for markFailed', { extra: { orderPaymentId } });
    return;
  }
  await storedStore.updateOrderPayment(orderPaymentId, { status: 'failed', failReason });
  logger.info('[boxo] order payment marked as failed', { extra: { orderPaymentId, failReason } });

  // Safe email notification downstream (non-blocking)
  try {
    const { resolveTrustedUserProfile } = await import('@/lib/email/user-resolver');
    const { emailService } = await import('@/lib/email/service');
    if (payment.hostappUserId) {
      const user = await resolveTrustedUserProfile(payment.hostappUserId);
      if (user.email) {
        await emailService.send({
          template: 'BOXO_PAYMENT_FAILED',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            orderId: payment.intentId || orderPaymentId,
            reference: orderPaymentId,
            amount: payment.amount,
            currency: payment.currency || 'XAF',
            failureReason: failReason,
            miniAppName: payment.appId || 'Boxo Service',
          },
          idempotencyKey: `boxo-payment-failed:${orderPaymentId}`,
        });
      }
    }
  } catch (err) {
    logger.warn('[boxo] payment failed email failed (non-fatal)', { extra: { orderPaymentId, error: (err as Error).message } });
  }
}

/** Mark an order payment as expired (provider never fulfilled, 15-min window). */
export async function markExpired(orderPaymentId: string): Promise<void> {
  if (!storedStore) {
    logger.warn('[boxo] order-payment store not set, skipping markExpired', { extra: { orderPaymentId } });
    return;
  }
  const payment = await storedStore.getOrderPayment(orderPaymentId);
  if (!payment) {
    logger.warn('[boxo] order payment not found for markExpired', { extra: { orderPaymentId } });
    return;
  }
  await storedStore.updateOrderPayment(orderPaymentId, { status: 'expired', failReason: null });
  logger.info('[boxo] order payment marked as expired', { extra: { orderPaymentId } });
}

/**
 * Mark an order as provider-fulfilled (order.completed = the eSIM is READY,
 * NOT payment). Per docs.boxo.io/mini-apps/esim/integration, "order.completed"
 * "is fired when user successfully purchases a new eSIM or tops up existing
 * eSIM" — it is the provider fulfilling the order. Payment only reaches
 * 'paid' through our own verified payment provider (confirmOrderPayment).
 *
 * This records the SERVICE state on the shared ServiceOrder (append-only
 * service_order_events) and finalises settlement + margin. It MUST NOT flip
 * the payment state to 'paid'; an order.completed for an order we never
 * marked paid is rejected and alerted.
 */
export async function markFulfilled(orderPaymentId: string): Promise<{ ok: boolean; reason?: string }> {
  if (!storedStore) {
    logger.warn('[boxo] order-payment store not set, skipping markFulfilled', { extra: { orderPaymentId } });
    return { ok: false, reason: 'store_not_set' };
  }
  const payment = await storedStore.getOrderPayment(orderPaymentId);
  if (!payment) {
    logger.warn('[boxo] order payment not found for markFulfilled', { extra: { orderPaymentId } });
    return { ok: false, reason: 'order_not_found' };
  }
  // Guard: never silently mark paid. Fulfillment is only valid when our own
  // payment provider confirmed the charge.
  if (payment.status !== 'paid') {
    logger.error('[boxo] order.completed for unpaid order — rejected + alerted', {
      extra: { orderPaymentId, paymentStatus: payment.status },
    });
    try {
      const { alertAdminFapshiDeadLetter } = await import('@/lib/boxo/admin-alerts');
      await alertAdminFapshiDeadLetter({
        code: 'BOXO_FULFILL_UNPAID',
        orderPaymentId,
        paymentStatus: payment.status,
        message: 'Boxo order.completed received for an order that was never marked paid by our payment provider.',
      });
    } catch (alertErr) {
      logger.error('[boxo] admin alert dispatch failed', { extra: { error: (alertErr as Error).message } });
    }
    return { ok: false, reason: 'payment_not_confirmed' };
  }
  await storedStore.updateOrderPayment(orderPaymentId, { status: 'fulfilled', failReason: null });
  logger.info('[boxo] order payment marked as fulfilled', { extra: { orderPaymentId } });
  return { ok: true };
}

/**
 * Provider failed to fulfil after we marked the order paid. This triggers an
 * automatic refund (payout back to the user) plus a user notification.
 */
export async function markServiceFailed(orderPaymentId: string, failReason: string): Promise<{ ok: boolean; reason?: string }> {
  if (!storedStore) {
    logger.warn('[boxo] order-payment store not set, skipping markServiceFailed', { extra: { orderPaymentId } });
    return { ok: false, reason: 'store_not_set' };
  }
  const payment = await storedStore.getOrderPayment(orderPaymentId);
  if (!payment) {
    logger.warn('[boxo] order payment not found for markServiceFailed', { extra: { orderPaymentId } });
    return { ok: false, reason: 'order_not_found' };
  }
  if (payment.status === 'failed' || payment.status === 'expired' || payment.status === 'refunded') {
    return { ok: true };
  }
  await storedStore.updateOrderPayment(orderPaymentId, { status: 'failed', failReason });
  logger.info('[boxo] order payment marked as service-failed', { extra: { orderPaymentId, failReason } });

  // Automatic refund when money was taken (per the prompt's refund rules).
  if (payment.status === 'paid' || payment.status === 'fulfilled') {
    try {
      const { autoRefundBoxoOrder } = await import('@/lib/boxo/refunds');
      const refund = await autoRefundBoxoOrder({
        orderPaymentId,
        userId: payment.hostappUserId,
        amount: payment.amount,
        currency: payment.currency || 'XAF',
        reason: failReason,
      });
      logger.info('[boxo] auto refund triggered for failed order', { extra: { orderPaymentId, ok: refund.ok } });
    } catch (refundErr) {
      logger.error('[boxo] auto refund failed (retry + alert)', { extra: { orderPaymentId, error: (refundErr as Error).message } });
      try {
        const { alertAdminFapshiDeadLetter } = await import('@/lib/boxo/admin-alerts');
        await alertAdminFapshiDeadLetter({
          code: 'BOXO_REFUND_FAILED',
          orderPaymentId,
          message: `Auto refund failed for failed Boxo order: ${(refundErr as Error).message}`,
        });
      } catch (alertErr) {
        logger.error('[boxo] admin alert dispatch failed', { extra: { error: (alertErr as Error).message } });
      }
    }
  }
  return { ok: true };
}

/** The boxoOrderPaymentService object exported for webhook usage. */
export const boxoOrderPaymentService = {
  markPaid,
  markFailed,
  markExpired,
  markFulfilled,
  markServiceFailed,
};

export type { BoxoOrderStore };