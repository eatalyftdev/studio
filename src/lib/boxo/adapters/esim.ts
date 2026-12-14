// ─── eSIM adapter ───────────────────────────────────────────────────────────
// The eSIM category is the flagship Boxo miniapp. When a user buys a data
// plan, the flow is:
//   1. Host creates a trusted intent (amount/currency/user) via createOrderIntent.
//   2. Boxo relays Create Order Payment; the adapter re-derives amount from the
//      intent and never trusts Boxo's copy.
//   3. Our payment provider (Fapshi) charges the user; on SUCCESS we call
//      confirmPayment, which provisions the eSIM via the Boxo client.
//   4. Boxo fires order.completed (fulfilment) → fulfilPayment records the
//      ICCID, activates the SIM in our service_order ledger.
//
// Refunds: if the provider fails to fulfil after we marked paid, failPayment
// triggers an automatic Fapshi payout back to the user (see refunds.ts).

import { logger } from '@/lib/server-logger';
import type { MiniappAdapter, MiniappServiceState, MiniappIntentResolution } from './index';
import type { BoxoOrderIntentInput } from '../boxo.schemas';
import type { BoxoOrderIntentRecord, BoxoOrderPaymentRecord, BoxoOrderStore } from '../boxo.order.store';
import { intentDocId } from '../boxo.order.service';

export const esimAdapter: MiniappAdapter = {
  category: 'esim',
  label: 'eSIM & Data',

  async resolveIntent(
    store: BoxoOrderStore,
    input: BoxoOrderIntentInput,
    uid: string,
  ): Promise<MiniappIntentResolution> {
    const id = intentDocId(input.miniappOrderId, uid);
    const existing = await store.getIntent(id);
    if (!existing) {
      return { ok: false, reason: 'No eSIM intent found for this order', code: 'ORDER_NOT_FOUND' };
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
    // Provision the eSIM via the Boxo client. On failure we mark failed and
    // the webhook handler will trigger a refund via failPayment.
    try {
      const { boxoClient } = await import('../boxo.client');
      const result = await boxoClient().activateEsim({
        appId: payment.appId,
        clientId: payment.clientId,
        orderPaymentId: payment.id,
        hostappUserId: payment.hostappUserId,
        amount: payment.amount,
        currency: payment.currency,
        providerRef,
      });

      if (!result.ok) {
        logger.error('[boxo/esim] activation failed', {
          extra: { orderPaymentId: payment.id, error: result.error },
        });
        return { state: 'failed', failReason: result.error || 'eSIM activation failed' };
      }

      // Record the ICCID (masked in logs) so we can react to SIM events.
      const iccid = result.iccid || '';
      await store.updateOrderPayment(payment.id, {
        status: 'fulfilled',
        failReason: null,
        customAttributes: {
          ...(payment.customAttributes || {}),
          providerRef,
          iccidMasked: iccid ? `****${iccid.slice(-4)}` : undefined,
          activatedAt: new Date().toISOString(),
        },
      });

      logger.info('[boxo/esim] eSIM activated', {
        extra: { orderPaymentId: payment.id, providerRef, iccidMasked: iccid ? `****${iccid.slice(-4)}` : undefined },
      });

      return { state: 'fulfilled' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('[boxo/esim] confirmPayment threw', { extra: { orderPaymentId: payment.id, error: msg } });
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
    logger.warn('[boxo/esim] eSIM order failed', { extra: { orderPaymentId: payment.id, reason } });
    return 'failed';
  },

  async fulfilPayment(
    store: BoxoOrderStore,
    payment: BoxoOrderPaymentRecord,
    details?: Record<string, unknown>,
  ): Promise<MiniappServiceState> {
    const iccid = String(details?.iccid ?? '');
    await store.updateOrderPayment(payment.id, {
      status: 'fulfilled',
      failReason: null,
      customAttributes: {
        ...(payment.customAttributes || {}),
        fulfilledAt: new Date().toISOString(),
        ...(iccid ? { iccidMasked: `****${iccid.slice(-4)}` } : {}),
      },
    });
    logger.info('[boxo/esim] eSIM fulfilled', { extra: { orderPaymentId: payment.id } });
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