// ─── Bill payments adapter ──────────────────────────────────────────────────
// Bill payments (utilities, subscriptions) flow:
//   1. Host creates a trusted intent (biller, amount, currency, user).
//   2. Boxo relays Create Order Payment; adapter re-derives amount from intent.
//   3. Fapshi charges; on SUCCESS confirmPayment submits the bill payment batch
//      to the provider. On failure the batch is cancelled.
//   4. Boxo fires order.completed → fulfilPayment records the receipt.

import { logger } from '@/lib/server-logger';
import type { MiniappAdapter, MiniappServiceState, MiniappIntentResolution } from './index';
import type { BoxoOrderIntentInput } from '../boxo.schemas';
import type { BoxoOrderIntentRecord, BoxoOrderPaymentRecord, BoxoOrderStore } from '../boxo.order.store';
import { intentDocId } from '../boxo.order.service';

export const billpayAdapter: MiniappAdapter = {
  category: 'billpay',
  label: 'Bill Payments',

  async resolveIntent(
    store: BoxoOrderStore,
    input: BoxoOrderIntentInput,
    uid: string,
  ): Promise<MiniappIntentResolution> {
    const id = intentDocId(input.miniappOrderId, uid);
    const existing = await store.getIntent(id);
    if (!existing) {
      return { ok: false, reason: 'No bill-payment intent found for this order', code: 'ORDER_NOT_FOUND' };
    }
    if (existing.uid !== uid) {
      return { ok: false, reason: 'User mismatch', code: 'USER_MISMATCH' };
    }
    if (existing.amount !== input.amount || existing.currency !== input.currency) {
      return { ok: false, reason: 'Amount/currency mismatch', code: 'AMOUNT_MISMATCH' };
    }
    return { ok: true, intent: existing };
  },

  async confirmPayment(
    store: BoxoOrderStore,
    payment: BoxoOrderPaymentRecord,
    providerRef: string,
  ): Promise<{ state: MiniappServiceState; failReason?: string }> {
    try {
      const { boxoClient } = await import('../boxo.client');
      const result = await boxoClient().request('/billpay/submit/', {
        method: 'POST',
        body: {
          app_id: payment.appId,
          client_id: payment.clientId,
          order_payment_id: payment.id,
          hostapp_user_id: payment.hostappUserId,
          amount: payment.amount,
          currency: payment.currency,
          provider_ref: providerRef,
        },
      });
      const body = result as { ok?: boolean; batchId?: string; error?: string };
      if (!body.ok) {
        logger.error('[boxo/billpay] submission failed', {
          extra: { orderPaymentId: payment.id, error: body.error },
        });
        return { state: 'failed', failReason: body.error || 'Bill payment submission failed' };
      }

      await store.updateOrderPayment(payment.id, {
        status: 'fulfilled',
        failReason: null,
        customAttributes: {
          ...(payment.customAttributes || {}),
          providerRef,
          batchId: body.batchId,
          submittedAt: new Date().toISOString(),
        },
      });

      logger.info('[boxo/billpay] bill payment submitted', {
        extra: { orderPaymentId: payment.id, providerRef, batchId: body.batchId },
      });

      return { state: 'fulfilled' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('[boxo/billpay] confirmPayment threw', { extra: { orderPaymentId: payment.id, error: msg } });
      return { state: 'failed', failReason: msg };
    }
  },

  async failPayment(
    store: BoxoOrderStore,
    payment: BoxoOrderPaymentRecord,
    reason: string,
  ): Promise<MiniappServiceState> {
    try {
      const { boxoClient } = await import('../boxo.client');
      await boxoClient().request('/billpay/cancel/', {
        method: 'POST',
        body: {
          app_id: payment.appId,
          client_id: payment.clientId,
          order_payment_id: payment.id,
          reason,
        },
      });
    } catch (err) {
      logger.warn('[boxo/billpay] cancel call failed (non-fatal)', {
        extra: { orderPaymentId: payment.id, error: (err as Error).message },
      });
    }

    await store.updateOrderPayment(payment.id, {
      status: 'failed',
      failReason: reason,
      customAttributes: {
        ...(payment.customAttributes || {}),
        failedAt: new Date().toISOString(),
      },
    });
    logger.warn('[boxo/billpay] bill payment failed', { extra: { orderPaymentId: payment.id, reason } });
    return 'failed';
  },

  async fulfilPayment(
    store: BoxoOrderStore,
    payment: BoxoOrderPaymentRecord,
    details?: Record<string, unknown>,
  ): Promise<MiniappServiceState> {
    await store.updateOrderPayment(payment.id, {
      status: 'fulfilled',
      failReason: null,
      customAttributes: {
        ...(payment.customAttributes || {}),
        fulfilledAt: new Date().toISOString(),
        ...(details || {}),
      },
    });
    logger.info('[boxo/billpay] bill payment fulfilled', { extra: { orderPaymentId: payment.id } });
    return 'fulfilled';
  },

  mapProviderEvent(eventType: string): MiniappServiceState | null {
    switch (eventType) {
      case 'order.completed':
        return 'fulfilled';
      case 'order.failed':
        return 'failed';
      case 'order.expired':
        return 'expired';
      case 'order.cancelled':
        return 'canceled';
      default:
        return null;
    }
  },
};