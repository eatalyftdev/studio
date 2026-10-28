/**
 * @fileOverview Boxo adapter — unified ServiceOrder state machine.
 *
 * ONE ServiceOrder type for every purchasable service (bus, hotel, handyman,
 * nanny, eSIM, bill payment, gift card, game purchases, native or from Boxo).
 *
 * State machine: created → pending_payment → paid → fulfilling → fulfilled
 *                created → pending_payment → failed
 *                created → expired / cancelled
 *                paid → refunded
 * Every transition is compare-and-set (CAS) and is recorded as an append-only
 * event in `service_order_events` so the order history is never rewritten.
 *
 * Money rule: fulfilment (fulfilling→fulfilled) starts ONLY after a verified
 * payment webhook moves the order to `paid`. The client never authorises
 * fulfilment — it only reports the payment result it received.
 */
import type { BoxoPaymentStatus } from './boxo.types';

export type ServiceOrderStatus =
  | 'created'
  | 'pending_payment'
  | 'paid'
  | 'fulfilling'
  | 'fulfilled'
  | 'failed'
  | 'refunded'
  | 'expired'
  | 'cancelled';

/** Allowed compare-and-set transitions: expected → next. */
const TRANSITIONS: Record<ServiceOrderStatus, ServiceOrderStatus[]> = {
  created:     ['pending_payment', 'expired', 'cancelled'],
  pending_payment: ['paid', 'failed', 'expired', 'cancelled'],
  paid:        ['fulfilling', 'refunded', 'cancelled'],
  fulfilling:  ['fulfilled', 'failed'],
  fulfilled:   [],
  failed:      [],            // terminal
  refunded:    [],            // terminal
  expired:     [],            // terminal
  cancelled:   [],            // terminal
};

export function allowedTransitions(from: ServiceOrderStatus): ServiceOrderStatus[] {
  return TRANSITIONS[from] ?? [];
}

export function canTransition(from: ServiceOrderStatus, to: ServiceOrderStatus): boolean {
  return allowedTransitions(from).includes(to);
}

/** Canonical service type codes — superset of payments/reference.ts codes. */
export const SERVICE_TYPES = [
  'bus', 'hotel', 'handyman', 'nanny', 'esim', 'giftcard', 'billpay', 'game',
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number];

export interface ServiceOrderItem {
  sku?: string;
  name?: string;
  quantity?: number;
  unitAmountMinor?: number;   // XAF minor units
  amountMinor?: number;       // line total minor units
}

export interface ServiceOrderInput {
  serviceType: ServiceType;
  amountMinor: number;        // net amount in XAF minor units
  currency: string;           // 'XAF'
  items?: ServiceOrderItem[];
  externalReference?: string; // miniapp order id, booking id, etc.
  metadata?: Record<string, unknown>;
}

export interface ServiceOrder {
  id: string;
  uid: string;                // EataLyft Firebase uid
  serviceType: ServiceType;
  amountMinor: number;
  currency: string;
  status: ServiceOrderStatus;
  version: number;            // CAS version — increments on every transition
  externalReference?: string;
  items: ServiceOrderItem[];
  paymentOrderId?: string;    // linked Boxo payment_order id
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  fulfilledAt?: string;
  failedAt?: string;
  refundedAt?: string;
  failReason?: string | null;
}

export interface ServiceOrderEvent {
  id: string;
  orderId: string;
  version: number;
  from: ServiceOrderStatus;
  to: ServiceOrderStatus;
  reason?: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

/** Build the next version and validate a CAS transition. */
export function nextVersion(order: ServiceOrder): number {
  return order.version + 1;
}

export function transitionOrder(
  order: ServiceOrder,
  to: ServiceOrderStatus,
  opts: { reason?: string | null; metadata?: Record<string, unknown> } = {},
): ServiceOrder {
  if (!canTransition(order.status, to)) {
    throw new ServiceOrderError(
      `Invalid transition ${order.status} → ${to}`,
      'INVALID_TRANSITION',
      409,
      { from: order.status, to },
    );
  }
  return {
    ...order,
    status: to,
    version: nextVersion(order),
    updatedAt: new Date().toISOString(),
    ...(to === 'paid'     ? { paidAt: new Date().toISOString() } : {}),
    ...(to === 'fulfilled' ? { fulfilledAt: new Date().toISOString() } : {}),
    ...(to === 'failed'    ? { failedAt: new Date().toISOString(),
                                 failReason: opts.reason ?? null } : {}),
    ...(to === 'refunded'  ? { refundedAt: new Date().toISOString() } : {}),
    ...(opts.metadata ? { metadata: { ...order.metadata, ...opts.metadata } } : {}),
  };
}

export class ServiceOrderError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'ServiceOrderError';
  }
}

export function isTerminal(status: ServiceOrderStatus): boolean {
  return ['fulfilled', 'failed', 'refunded', 'expired', 'cancelled'].includes(status);
}

export function isPayable(status: ServiceOrderStatus): boolean {
  return status === 'pending_payment';
}

export function isFulfilled(status: ServiceOrderStatus): boolean {
  return status === 'fulfilled';
}

/* -- Re-exported namespace for webhook route imports -- */
export const boxoOrderService = {
  allowedTransitions,
  canTransition,
  nextVersion,
  transitionOrder,
  isTerminal,
  isPayable,
  isFulfilled,
  SERVICE_TYPES,
  ServiceOrderStatus,
  ServiceOrder,
  ServiceOrderInput,
  ServiceOrderEvent,
  ServiceOrderError,
};
