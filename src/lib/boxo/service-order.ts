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
  | 'expired';

export type ServiceOrderInput = {
  userId: string;
  serviceType: ServiceType;
  simId?: string;
  amount: number;
  currency: string;
  metadata?: Record<string, unknown>;
};

/* -- ServiceOrder type -- */
export type ServiceOrder = {
  id: string;
  userId: string;
  serviceType: ServiceType;
  simId?: string;
  status: ServiceOrderStatus;
  amount: number;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
  // ... other fields
};

/* -- ServiceOrderEvent type -- */
export type ServiceOrderEvent =
  | { type: 'status_change'; from: ServiceOrderStatus; to: ServiceOrderStatus; timestamp: Date }
  | { type: 'payment_initiated'; timestamp: Date }
  | { type: 'payment_completed'; timestamp: Date }
  | { type: 'payment_failed'; timestamp: Date; reason: string }
  | { type: 'refund_initiated'; amount: number; timestamp: Date }
  | { type: 'refund_completed'; timestamp: Date }
  | { type: 'canceled'; timestamp: Date };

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

/* -- boxoOrderService exports -- */
export const boxoOrderService = {
  allowedTransitions: (from: ServiceOrderStatus): ServiceOrderStatus[] => {
    const transitions: Record<ServiceOrderStatus, ServiceOrderStatus[]> = {
      draft: ['pending'],
      pending: ['confirmed', 'canceled'],
      confirmed: ['paying', 'canceled'],
      paying: ['paid', 'partially_refunded'],
      paid: ['partially_refunded', 'fully_refunded', 'canceled'],
      partially_refunded: ['fully_refunded', 'canceled'],
      fully_refunded: [],
      refunded: [],
      canceled: [],
      expired: [],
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
    ];
    const idx = order.indexOf(status);
    return idx >= 0 && idx < order.length - 1 ? order[idx + 1] : status;
  },
  isTerminal: (status: ServiceOrderStatus): boolean => {
    return ['fully_refunded', 'refunded', 'canceled', 'expired'].includes(status);
  },
  isPayable: (status: ServiceOrderStatus): boolean => {
    return ['pending', 'confirmed', 'paying', 'paid'].includes(status);
  },
  isFulfilled: (status: ServiceOrderStatus): boolean => {
    return ['fully_refunded', 'refunded'].includes(status);
  },
};

/* -- Helper: ServiceType enum -- */
export type ServiceType = 'voice' | 'data' | 'sms' | 'mms' | 'mobility';

/* -- SERVICE_TYPES constant -- */
export const SERVICE_TYPES_ENUM = {
  voice: 'voice',
  data: 'data',
  sms: 'sms',
  mms: 'mms',
  mobility: 'mobility',
};

