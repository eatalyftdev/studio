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

/** Mark an order payment as expired. */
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

/** Notify customer on Boxo order creation */
export async function notifyBoxoOrderCreated(params: {
  userId: string;
  orderId: string;
  amount: number | string;
  currency?: string;
  miniAppName?: string;
  reference: string;
}): Promise<void> {
  try {
    const { resolveTrustedUserProfile } = await import('@/lib/email/user-resolver');
    const { emailService } = await import('@/lib/email/service');
    const user = await resolveTrustedUserProfile(params.userId);
    if (user.email) {
      await emailService.send({
        template: 'BOXO_ORDER_CREATED',
        to: user.email,
        variables: {
          recipientName: user.displayName || undefined,
          orderId: params.orderId,
          amount: params.amount,
          currency: params.currency || 'XAF',
          reference: params.reference,
          miniAppName: params.miniAppName || 'Boxo Service',
        },
        idempotencyKey: `boxo-order-created:${params.orderId}`,
      });
    }
  } catch (err) {
    logger.warn('[boxo] order created email failed (non-fatal)', { extra: { error: (err as Error).message } });
  }
}

/** Notify customer on Boxo fulfillment */
export async function notifyBoxoFulfillment(params: {
  userId: string;
  orderId: string;
  success: boolean;
  miniAppName?: string;
  fulfillmentDetails?: string;
  failureReason?: string;
}): Promise<void> {
  try {
    const { resolveTrustedUserProfile } = await import('@/lib/email/user-resolver');
    const { emailService } = await import('@/lib/email/service');
    const user = await resolveTrustedUserProfile(params.userId);
    if (user.email) {
      await emailService.send({
        template: params.success ? 'BOXO_FULFILLMENT_SUCCESSFUL' : 'BOXO_FULFILLMENT_FAILED',
        to: user.email,
        variables: {
          recipientName: user.displayName || undefined,
          orderId: params.orderId,
          amount: 0,
          reference: params.orderId,
          miniAppName: params.miniAppName || 'Boxo Service',
          fulfillmentDetails: params.fulfillmentDetails,
          failureReason: params.failureReason,
        },
        idempotencyKey: `boxo-fulfillment-${params.success ? 'success' : 'failed'}:${params.orderId}`,
      });
    }
  } catch (err) {
    logger.warn('[boxo] fulfillment email failed (non-fatal)', { extra: { error: (err as Error).message } });
  }
}

/** The boxoOrderPaymentService object exported for webhook usage. */
export const boxoOrderPaymentService = {
  markPaid,
  markFailed,
  markExpired,
};

export type { BoxoOrderStore };