/* -- ServiceOrder status transitions -- */
export const SERVICE_TYPES = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  CANCELED: 'canceled',
  PENDING: 'pending',
};

/* -- ServiceOrder statuses -- */
export type ServiceOrderStatus =
  | 'draft'
  | 'pending'
  | 'confirmed'
  | 'paying'
  | 'paid'
  | 'partially_refunded'
  | 'fully_refunded'
  | 'refunded'
  | 'canceled'
  | 'cancelled'
  | 'expired'
  | 'created'
  | 'fulfilled'
  | 'failed'
  | 'pending_payment'
  | 'fulfilling';

export type ServiceType = 'voice' | 'data' | 'sms' | 'mms' | 'mobility';

export type ServiceOrderInput = {
  userId: string;
  serviceType: ServiceType;
  simId?: string;
  amount: number;
  amountMinor: number;
  currency: string;
  externalReference?: string;
  items?: { sku?: string; name?: string; quantity?: number; unitAmountMinor?: number; amountMinor?: number }[];
  metadata?: Record<string, unknown>;
};

/* -- ServiceOrder type -- */
export type ServiceOrder = {
  id: string;
  uid: string;
  userId: string;
  serviceType: ServiceType;
  simId?: string;
  status: ServiceOrderStatus;
  amount: number;
  amountMinor: number;
  currency: string;
  externalReference?: string;
  items?: { sku?: string; name?: string; quantity?: number; unitAmountMinor?: number; amountMinor?: number }[];
  version: number;
  paymentOrderId?: string;
  metadata?: Record<string, unknown>;
  failReason?: string | null;
  createdAt: Date;
  updatedAt: Date;
  // ... other fields
};

/* -- ServiceOrderEvent type -- */
export type ServiceOrderEvent =
  | { id: string; type: 'status_change'; from: ServiceOrderStatus; to: ServiceOrderStatus; timestamp: Date }
  | { id: string; type: 'payment_initiated'; timestamp: Date }
  | { id: string; type: 'payment_completed'; timestamp: Date }
  | { id: string; type: 'payment_failed'; timestamp: Date; reason: string }
  | { id: string; type: 'refund_initiated'; amount: number; timestamp: Date }
  | { id: string; type: 'refund_completed'; timestamp: Date }
  | { id: string; type: 'canceled'; timestamp: Date };

/* -- ServiceOrderError type -- */
export class ServiceOrderError extends Error {
  code: string;
  details?: unknown;
  timestamp: Date;

  constructor(message: string, code: string, details?: unknown) {
    super(message);
    this.name = 'ServiceOrderError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date();
  }
}

/* -- Standalone status helper functions -- */
const TERMINAL_STATUSES: ServiceOrderStatus[] = [
  'fulfilled', 'failed', 'refunded', 'fully_refunded', 'expired', 'canceled', 'cancelled',
];

const ALLOWED_TRANSITIONS: Record<ServiceOrderStatus, ServiceOrderStatus[]> = {
  draft: ['created', 'pending'],
  pending: ['confirmed', 'pending_payment', 'canceled', 'cancelled', 'failed', 'expired'],
  confirmed: ['pending_payment', 'paying', 'canceled', 'cancelled', 'failed', 'expired'],
  paying: ['paid', 'failed', 'expired', 'canceled', 'cancelled'],
  created: ['pending_payment', 'expired', 'canceled', 'cancelled'],
  pending_payment: ['paid', 'failed', 'expired', 'canceled', 'cancelled'],
  paid: ['fulfilling', 'refunded', 'partially_refunded', 'fully_refunded', 'canceled', 'cancelled'],
  fulfilling: ['fulfilled', 'failed'],
  fulfilled: [],
  failed: [],
  refunded: [],
  partially_refunded: ['fully_refunded'],
  fully_refunded: [],
  canceled: [],
  cancelled: [],
  expired: [],
};

export function canTransition(from: ServiceOrderStatus, to: ServiceOrderStatus): boolean {
  return (ALLOWED_TRANSITIONS[from] ?? []).includes(to);
}

export function isTerminal(status: ServiceOrderStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function isPayable(status: ServiceOrderStatus): boolean {
  return status === 'pending_payment';
}

export function isFulfilled(status: ServiceOrderStatus): boolean {
  return status === 'fulfilled';
}

export function transitionOrder(
  order: ServiceOrder,
  to: ServiceOrderStatus,
  metadata?: Partial<ServiceOrder>,
): ServiceOrder {
  if (!canTransition(order.status, to)) {
    throw new ServiceOrderError(
      `Invalid service-order transition: ${order.status} → ${to}.`,
      'INVALID_TRANSITION',
      { from: order.status, to },
    );
  }
  return {
    ...order,
    ...metadata,
    status: to,
    version: (order.version || 0) + 1,
    updatedAt: new Date(),
  };
}

export async function markSimActivated(
  deps: { store: { getOrder(id: string): Promise<ServiceOrder | null>; updateOrderCAS(id: string, order: ServiceOrder, expectedVersion: number): Promise<ServiceOrder> } },
  simId: string,
): Promise<void> {
  const order = await deps.store.getOrder(simId);
  if (!order) return;
  if (isTerminal(order.status)) return;
  const activated = transitionOrder(order, 'paid');
  await deps.store.updateOrderCAS(simId, activated, order.version);
}

export async function markSimExpired(
  deps: { store: { getOrder(id: string): Promise<ServiceOrder | null>; updateOrderCAS(id: string, order: ServiceOrder, expectedVersion: number): Promise<ServiceOrder> } },
  simId: string,
): Promise<void> {
  const order = await deps.store.getOrder(simId);
  if (!order) return;
  if (isTerminal(order.status)) return;
  const expired = transitionOrder(order, 'expired');
  await deps.store.updateOrderCAS(simId, expired, order.version);
}

export async function notifyDataZero(
  deps: { store: { appendEvent(event: any): Promise<void>; getOrder(id: string): Promise<ServiceOrder | null> } },
  simId: string,
): Promise<void> {
  const order = await deps.store.getOrder(simId);
  if (!order) return;
  const now = new Date().toISOString();
  await deps.store.appendEvent({
    id: `data_zero_${simId}_${Date.now()}`,
    orderId: simId,
    version: order.version,
    from: order.status,
    to: order.status,
    reason: 'data_zero',
    metadata: { event: 'sim_data_zero', timestamp: now },
    createdAt: now,
  });
}

export async function notifyDataLow(
  deps: { store: { appendEvent(event: any): Promise<void>; getOrder(id: string): Promise<ServiceOrder | null> } },
  simId: string,
): Promise<void> {
  const order = await deps.store.getOrder(simId);
  if (!order) return;
  const now = new Date().toISOString();
  await deps.store.appendEvent({
    id: `data_low_${simId}_${Date.now()}`,
    orderId: simId,
    version: order.version,
    from: order.status,
    to: order.status,
    reason: 'data_low',
    metadata: { event: 'sim_data_low', timestamp: now },
    createdAt: now,
  });
}

/* -- Backward-compatible service object -- */
export const boxoOrderService = {
  allowedTransitions: (from: ServiceOrderStatus): ServiceOrderStatus[] => [...(ALLOWED_TRANSITIONS[from] ?? [])],
  canTransition,
  isTerminal,
  isPayable,
  isFulfilled,
  nextVersion: (status: ServiceOrderStatus): ServiceOrderStatus => {
    const next = ALLOWED_TRANSITIONS[status]?.[0];
    return next ?? status;
  },
};

/* -- SERVICE_TYPES constant -- */
export const SERVICE_TYPES_ENUM = {
  voice: 'voice',
  data: 'data',
  sms: 'sms',
  mms: 'mms',
  mobility: 'mobility',
};

