/**
 * @fileOverview Boxo adapter — ServiceOrder orchestration.
 *
 * Creates a ServiceOrder, links it to a payment (via the existing
 * /api/payments/initiate node), and drives fulfilment only after a verified
 * payment webhook. All money movement goes through the existing wallet +
 * webhook path — this module never touches balances directly.
 */
import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import { buildPaymentReference, serviceTypeCode } from '@/lib/payments/reference';
import { protocolFeeFor, totalFor } from '@/lib/payments/fees';
import { withAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { logger } from '@/lib/server-logger';
import type {
  ServiceOrder,
import { transitionOrder, isTerminal, isPayable, ServiceOrderError } from './service-order';
import { MemoryServiceOrderStore } from './service-order.store';
  ServiceOrderStatus,
  ServiceOrderInput,
} from './service-order';
import { transitionOrder, isTerminal, isPayable, ServiceOrderError } from './service-order';
import { MemoryServiceOrderStore } from './service-order.store';

export interface ServiceOrderDeps {
  store: {
    getOrder(id: string): Promise<ServiceOrder | null>;
    createOrder(order: ServiceOrder): Promise<ServiceOrder>;
    updateOrderCAS(
      id: string,
      order: ServiceOrder,
      expectedVersion: number,
    ): Promise<ServiceOrder>;
    linkPaymentOrder(orderId: string, paymentOrderId: string): Promise<void>;
  };
}

export interface CreateServiceOrderResult {
  order: ServiceOrder;
  paymentReference: string;
  amountMinor: number;
  totalMinor: number;
  feeMinor: number;
}

/** Doc id is a hash — never raw user input. */
export function serviceOrderDocId(uid: string, externalReference: string): string {
  return 'ord_' + createHash('sha256').update(`${uid}\u0000${externalReference}`).digest('hex').slice(0, 40);
}

export function paymentOrderDocId(orderId: string): string {
  return 'pay_' + createHash('sha256').update(`payment:${orderId}`).digest('hex').slice(0, 40);
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function emptyOrder(
  uid: string,
  input: ServiceOrderInput,
  now: string,
): ServiceOrder {
  const id = serviceOrderDocId(uid, input.externalReference ?? '');
  return {
    id,
    uid,
    serviceType: input.serviceType,
    amountMinor: Math.max(0, Math.floor(Number(input.amountMinor || 0))),
    currency: input.currency.toUpperCase(),
    status: 'created',
    version: 1,
    externalReference: input.externalReference ?? undefined,
    items: input.items ?? [],
    metadata: input.metadata ?? {},
    createdAt: now,
    updatedAt: now,
  };
}

/** Create a new ServiceOrder in `created` state and advance to `pending_payment`.
 * Idempotent: same `externalReference` + uid → same order id → returns existing.
 */
export async function createServiceOrder(
  deps: ServiceOrderDeps,
  input: ServiceOrderInput,
  uid: string,
): Promise<ServiceOrder> {
  const now = nowISO();
  const order = emptyOrder(uid, input, now);
  const existing = await deps.store.getOrder(order.id);
  if (existing) return existing;
  await deps.store.createOrder(order);
  const advanced = transitionOrder(order, 'pending_payment');
  await deps.store.updateOrderCAS(order.id, advanced, order.version);
  return advanced;
}

/** Get an order by id. */
export async function getServiceOrder(
  store: ServiceOrderDeps['store'],
  id: string,
): Promise<ServiceOrder | null> {
  return store.getOrder(id);
}

/**
 * Initiate payment for a ServiceOrder. Calls the canonical
 * /api/payments/initiate node so gateway routing, fallback and webhook
 * finalization are shared with every other charge. Links the resulting
 * trxID as the order's paymentOrderId.
 */
export async function initiateServiceOrderPayment(
  deps: ServiceOrderDeps,
  orderId: string,
  uid: string,
  method: 'WALLET' | 'MTN' | 'ORANGE' | 'CARD',
  phone?: string,
): Promise<{ reference: string; trxID: string; status: string }> {
  const order = await deps.store.getOrder(orderId);
  if (!order) throw new ServiceOrderError('Order not found.', 'ORDER_NOT_FOUND', 404);
  if (order.uid !== uid) throw new ServiceOrderError('Forbidden.', 'FORBIDDEN', 403);
  if (!isPayable(order.status)) {
    throw new ServiceOrderError(`Order not payable (${order.status}).`, 'ORDER_NOT_PAYABLE', 409);
  }
  if (isTerminal(order.status)) {
    throw new ServiceOrderError('Order is terminal.', 'ORDER_TERMINAL', 409);
  }

  const fee = protocolFeeFor(order.amountMinor);
  const total = totalFor(order.amountMinor);
  const reference = buildPaymentReference({
    serviceType: order.serviceType,
    uniqueId: order.id,
  });

  // Forward to the canonical initiation node with the session cookie so its
  // own `withAuth` gate and rate limit apply.
  const initReq = new Request('http://localhost/api/payments/initiate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      paymentRequestId: order.id,
      service: method,
      ...(phone ? { phoneNumber: phone } : {}),
    }),
  });

  // Re-export the initiate handler by importing the route module lazily to
  // avoid a circular import at module load time.
  const { POST: initiatePayment } = await import('@/app/api/payments/initiate/route');
  const res = await initiatePayment(
    initReq as unknown as NextRequest,
    { params: {} },
  );
  const json = await res.json();
  if (!res.ok) {
    throw new ServiceOrderError(
      json.error ?? 'Payment initiation failed.',
      'PAYMENT_INITIATE_FAILED',
      res.status,
      json,
    );
  }

  const trxID = json.trxID || json.reference;
  await deps.store.linkPaymentOrder(order.id, trxID);
  const linked = await deps.store.getOrder(order.id);
  if (!linked) throw new ServiceOrderError('Order lost after link.', 'ORDER_LOST', 500);

  return { reference, trxID: trxID ?? reference, status: json.status ?? 'processing' };
}

/**
 * Confirm a ServiceOrder payment — called ONLY from a verified payment
 * webhook (Notch/MeSomb/Boxo). Transitions pending_payment → paid →
 * fulfilling → fulfilled. Idempotent: already-paid orders return as-is.
 */
export async function confirmServiceOrderPayment(
  deps: ServiceOrderDeps,
  orderId: string,
  trxID: string,
  status: 'paid' | 'failed' | 'cancelled',
  failReason?: string | null,
): Promise<ServiceOrder> {
  const order = await deps.store.getOrder(orderId);
  if (!order) throw new ServiceOrderError('Order not found.', 'ORDER_NOT_FOUND', 404);

  if (order.status === 'paid' && status === 'paid') {
    return order; // idempotent
  }
  if (isTerminal(order.status)) {
    return order; // already terminal — ignore duplicate webhook
  }

  let next: ServiceOrder;
  if (status === 'paid') {
    next = transitionOrder(order, 'paid');
    next = transitionOrder(next, 'fulfilling');
    next = transitionOrder(next, 'fulfilled');
  } else {
    next = transitionOrder(order, 'failed', { reason: failReason ?? null });
  }

  const stored = await deps.store.updateOrderCAS(order.id, next, order.version);
  if (next.status === 'fulfilled') {
    logger.info('[service-order] fulfilled', { extra: { orderId, trxID } });
  } else if (next.status === 'failed') {
    logger.warn('[service-order] failed', { extra: { orderId, trxID, failReason } });
  }
  return stored;
}

/** Refund a paid ServiceOrder (paid → refunded). */
export async function refundServiceOrder(
  deps: ServiceOrderDeps,
  orderId: string,
  uid: string,
): Promise<ServiceOrder> {
  const order = await deps.store.getOrder(orderId);
  if (!order) throw new ServiceOrderError('Order not found.', 'ORDER_NOT_FOUND', 404);
  if (order.uid !== uid) throw new ServiceOrderError('Forbidden.', 'FORBIDDEN', 403);
  if (order.status !== 'paid') {
    throw new ServiceOrderError('Only paid orders can be refunded.', 'ORDER_NOT_PAID', 409);
  }
  const refunded = transitionOrder(order, 'refunded');
  return deps.store.updateOrderCAS(order.id, refunded, order.version);
}

/** Mark a service order SIM as activated. */
export async function markSimActivated(
  deps: BoxoOrderServiceDeps,
  simId: string,
): Promise<void> {
  const order = await deps.store.getOrder(simId);
  if (!order) {
    logger.warn('[service-order] SIM order not found for activation', { simId });
    return;
  }
  if (isTerminal(order.status)) {
    logger.warn('[service-order] SIM order already terminal', { simId, status: order.status });
    return;
  }
  const activated = transitionOrder(order, 'paid');
  await deps.store.updateOrderCAS(simId, activated, order.version);
  logger.info('[service-order] SIM activated', { simId, orderId: activated.id });
}

/** Mark a service order SIM as expired. */
export async function markSimExpired(
  deps: BoxoOrderServiceDeps,
  simId: string,
): Promise<void> {
  const order = await deps.store.getOrder(simId);
  if (!order) {
    logger.warn('[service-order] SIM order not found for expiration', { simId });
    return;
  }
  if (isTerminal(order.status)) {
    logger.warn('[service-order] SIM order already terminal', { simId, status: order.status });
    return;
  }
  const expired = transitionOrder(order, 'expired');
  await deps.store.updateOrderCAS(simId, expired, order.version);
  logger.info('[service-order] SIM expired', { simId, orderId: expired.id });
}

/** Notify data-zero event for a SIM order. */
export async function notifyDataZero(
  deps: BoxoOrderServiceDeps,
  simId: string,
): Promise<void> {
  const order = await deps.store.getOrder(simId);
  if (!order) {
    logger.warn('[service-order] SIM order not found for data-zero', { simId });
    return;
  }
  // Append a data-zero event metadata
  const now = new Date().toISOString();
  await deps.store.appendEvent({
    id: `data_zero_${simId}_${Date.now()}`,
    orderId: simId,
    version: order.version,
    from: order.status,
    to: order.status, // status unchanged
    reason: 'data_zero',
    metadata: { event: 'sim_data_zero', timestamp: now },
    createdAt: now,
  });
  logger.info('[service-order] data-zero notified', { simId, orderId: order.id });
}

/** Notify data-low event for a SIM order. */
export async function notifyDataLow(
  deps: BoxoOrderServiceDeps,
  simId: string,
): Promise<void> {
  const order = await deps.store.getOrder(simId);
  if (!order) {
    logger.warn('[service-order] SIM order not found for data-low', { simId });
    return;
  }
  // Append a data-low event metadata
  const now = new Date().toISOString();
  await deps.store.appendEvent({
    id: `data_low_${simId}_${Date.now()}`,
    orderId: simId,
    version: order.version,
    from: order.status,
    to: order.status, // status unchanged
    reason: 'data_low',
    metadata: { event: 'sim_data_low', timestamp: now },
    createdAt: now,
  });
  logger.info('[service-order] data-low notified', { simId, orderId: order.id });
}

export type { ServiceOrder, ServiceOrderStatus, ServiceOrderInput };
