// ─── Games adapter ──────────────────────────────────────────────────────────
// Games & Rewards flow:
//   1. Host creates a trusted intent (in-game purchase, amount, currency, user).
//   2. Boxo relays Create Order Payment; adapter re-derives amount from intent.
//   3. Fapshi charges; on SUCCESS confirmPayment credits the user's game wallet
//      and logs the transaction. On failure no credits are issued.
//   4. Boxo fires order.completed → fulfilPayment records the wallet credit.

import { logger } from '@/lib/server-logger';
import type { MiniappAdapter, MiniappServiceState, MiniappIntentResolution } from './index';
import type { BoxoOrderIntentInput } from '../boxo.schemas';
import type { BoxoOrderIntentRecord, BoxoOrderPaymentRecord, BoxoOrderStore } from '../boxo.order.store';
import { intentDocId } from '../boxo.order.service';

export const gamesAdapter: MiniappAdapter = {
  category: 'games',
  label: 'Games & Rewards',

  async resolveIntent(
    store: BoxoOrderStore,
    input: BoxoOrderIntentInput,
    uid: string,
  ): Promise<MiniappIntentResolution> {
    const id = intentDocId(input.miniappOrderId, uid);
    const existing = await store.getIntent(id);
    if (!existing) {
      return { ok: false, reason: 'No game intent found for this order', code: 'ORDER_NOT_FOUND' };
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
      const result = await boxoClient().request('/games/credit/', {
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
      const body = result as { ok?: boolean; creditId?: string; error?: string };
      if (!body.ok) {
        logger.error('[boxo/games] credit failed', {
          extra: { orderPaymentId: payment.id, error: body.error },
        });
        return { state: 'failed', failReason: body.error || 'Game credit failed' };
      }

      await store.updateOrderPayment(payment.id, {
        status: 'fulfilled',
        failReason: null,
        customAttributes: {
          ...(payment.customAttributes || {}),
          providerRef,
          creditId: body.creditId,
          creditedAt: new Date().toISOString(),
        },
      });

      logger.info('[boxo/games] game wallet credited', {
        extra: { orderPaymentId: payment.id, providerRef, creditId: body.creditId },
      });

      return { state: 'fulfilled' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('[boxo/games] confirmPayment threw', { extra: { orderPaymentId: payment.id, error: msg } });
      return { state: 'failed', failReason: msg };
    }
  },

  async failPayment(
    store: BoxoOrderStore,
    payment: BoxoOrderPaymentRecord,
    reason: string,
  ): Promise<MiniappServiceState> {
    await store.updateOrderPayment(payment.id, {
      status: 'failed',
      failReason: reason,
      customAttributes: {
        ...(payment.customAttributes || {}),
        failedAt: new Date().toISOString(),
      },
    });
    logger.warn('[boxo/games] game order failed', { extra: { orderPaymentId: payment.id, reason } });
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
    logger.info('[boxo/games] game fulfilled', { extra: { orderPaymentId: payment.id } });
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