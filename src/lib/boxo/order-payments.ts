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
    logger.warn('[boxo] order-payment store not set, skipping markPaid', { orderPaymentId });
    return;
  }
  const payment = await storedStore.getOrderPayment(orderPaymentId);
  if (!payment) {
    logger.warn('[boxo] order payment not found for markPaid', { orderPaymentId });
    return;
  }
  await storedStore.updateOrderPayment(orderPaymentId, { status: 'paid', failReason: null });
  logger.info('[boxo] order payment marked as paid', { orderPaymentId });
}

/** Mark an order payment as failed. */
export async function markFailed(orderPaymentId: string, failReason: string): Promise<void> {
  if (!storedStore) {
    logger.warn('[boxo] order-payment store not set, skipping markFailed', { orderPaymentId });
    return;
  }
  const payment = await storedStore.getOrderPayment(orderPaymentId);
  if (!payment) {
    logger.warn('[boxo] order payment not found for markFailed', { orderPaymentId });
    return;
  }
  await storedStore.updateOrderPayment(orderPaymentId, { status: 'failed', failReason });
  logger.info('[boxo] order payment marked as failed', { orderPaymentId, failReason });
}

/** Mark an order payment as expired. */
export async function markExpired(orderPaymentId: string): Promise<void> {
  if (!storedStore) {
    logger.warn('[boxo] order-payment store not set, skipping markExpired', { orderPaymentId });
    return;
  }
  const payment = await storedStore.getOrderPayment(orderPaymentId);
  if (!payment) {
    logger.warn('[boxo] order payment not found for markExpired', { orderPaymentId });
    return;
  }
  await storedStore.updateOrderPayment(orderPaymentId, { status: 'expired', failReason: null });
  logger.info('[boxo] order payment marked as expired', { orderPaymentId });
}

/** The boxoOrderPaymentService object exported for webhook usage. */
export const boxoOrderPaymentService = {
  markPaid,
  markFailed,
  markExpired,
};

export type { BoxoOrderStore };