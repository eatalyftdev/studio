// ─── Hotels adapter ─────────────────────────────────────────────────────────
// Hotel bookings flow:
//   1. Host creates a trusted intent (room nights, amount, currency, user).
//   2. Boxo relays Create Order Payment; adapter re-derives amount from intent.
//   3. Fapshi charges; on SUCCESS confirmPayment creates a provisional reservation
//      and issues a voucher code. On failure the room is released.
//   4. Boxo fires order.completed → fulfilPayment confirms the reservation.

import { logger } from '@/lib/server-logger';
import type { MiniappAdapter, MiniappServiceState, MiniappIntentResolution } from './index';
import type { BoxoOrderIntentInput } from '../boxo.schemas';
import type { BoxoOrderIntentRecord, BoxoOrderPaymentRecord, BoxoOrderStore } from '../boxo.order.store';
import { intentDocId } from '../boxo.order.service';

export const hotelsAdapter: MiniappAdapter = {
  category: 'hotels',
  label: 'Hotels & Stays',

  async resolveIntent(
    store: BoxoOrderStore,
    input: BoxoOrderIntentInput,
    uid: string,
  ): Promise<MiniappIntentResolution> {
    const id = intentDocId(input.miniappOrderId, uid);
    const existing = await store.getIntent(id);
    if (!existing) {
      return { ok: false, reason: 'No hotel intent found for this order', code: 'ORDER_NOT_FOUND' };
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
    // Provisional reservation + voucher. On failure the room is released and
    // the webhook handler triggers a refund via failPayment.
    try {
      const { boxoClient } = await import('../boxo.client');
      const result = await boxoClient().request('/hotels/reserve/', {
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
      const body = result as { ok?: boolean; voucher?: string; error?: string };
      if (!body.ok) {
        logger.error('[boxo/hotels] reservation failed', {
          extra: { orderPaymentId: payment.id, error: body.error },
        });
        return { state: 'failed', failReason: body.error || 'Hotel reservation failed' };
      }

      await store.updateOrderPayment(payment.id, {
        status: 'fulfilled',
        failReason: null,
        customAttributes: {
          ...(payment.customAttributes || {}),
          providerRef,
          voucher: body.voucher,
          reservedAt: new Date().toISOString(),
        },
      });

      logger.info('[boxo/hotels] reservation confirmed', {
        extra: { orderPaymentId: payment.id, providerRef, voucher: body.voucher },
      });

      return { state: 'fulfilled' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('[boxo/hotels] confirmPayment threw', { extra: { orderPaymentId: payment.id, error: msg } });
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
      await boxoClient().request('/hotels/release/', {
        method: 'POST',
        body: {
          app_id: payment.appId,
          client_id: payment.clientId,
          order_payment_id: payment.id,
          reason,
        },
      });
    } catch (err) {
      logger.warn('[boxo/hotels] release call failed (non-fatal)', {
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
    logger.warn('[boxo/hotels] hotel order failed', { extra: { orderPaymentId: payment.id, reason } });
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
    logger.info('[boxo/hotels] hotel fulfilled', { extra: { orderPaymentId: payment.id } });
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