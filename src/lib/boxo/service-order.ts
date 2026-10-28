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
export function isTerminal(status: ServiceOrderStatus): boolean {
  return ['fully_refunded', 'refunded', 'canceled', 'expired', 'failed'].includes(status);
}

export function isPayable(status: ServiceOrderStatus): boolean {
  return ['pending', 'confirmed', 'paying', 'paid', 'created'].includes(status);
}

export function transitionOrder(order: ServiceOrder, to: ServiceOrderStatus, metadata?: Record<string, unknown>): ServiceOrder {
  return {
    ...order,
    status: to,
    version: (order.version || 0) + 1,
    updatedAt: new Date(),
    ...metadata,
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

/* -- boxoOrderService exports -- */
export const boxoOrderService = {
  allowedTransitions: (from: ServiceOrderStatus): ServiceOrderStatus[] => {
    const transitions: Record<ServiceOrderStatus, ServiceOrderStatus[]> = {
      draft: ['pending', 'created'],
      pending: ['confirmed', 'canceled', 'failed', 'pending_payment'],
      confirmed: ['paying', 'canceled', 'failed'],
      paying: ['paid', 'partially_refunded', 'failed'],
      paid: ['partially_refunded', 'fully_refunded', 'canceled', 'failed', 'fulfilled'],
      partially_refunded: ['fully_refunded', 'canceled', 'failed'],
      fully_refunded: [],
      refunded: [],
      canceled: [],
      expired: [],
      created: ['pending', 'paid', 'failed', 'pending_payment'],
      fulfilling: ['fulfilled', 'failed'],
      fulfilled: [],
      failed: [],
      pending_payment: ['confirmed', 'canceled', 'failed'],
    };
    return transitions[from] || [];
  },
  canTransition: (from: ServiceOrderStatus, to: ServiceOrderStatus): boolean => {
    return boxoOrderService.allowedTransitions(from).includes(to);
  },
  nextVersion: (status: ServiceOrderStatus): ServiceOrderStatus => {
    const order: ServiceOrderStatus[] = [
      'draft', 'pending', 'confirmed', 'paying', 'paid',
      'partially_refunded', 'fully_refunded', 'refunded', 'canceled',
      'created', 'fulfilling', 'fulfilled', 'failed',
    ];
    const idx = order.indexOf(status);
    return idx >= 0 && idx < order.length - 1 ? order[idx + 1] : status;
  },
  isTerminal,
  isPayable,
  isFulfilled: (status: ServiceOrderStatus): boolean => {
    return ['fully_refunded', 'refunded', 'failed'].includes(status);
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

