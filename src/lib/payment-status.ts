export type InternalPaymentStatus = 'success' | 'failed' | 'processing';

const SUCCESS_STATUSES = new Set([
  'SUCCESS',
  'SUCCESSFUL',
  'COMPLETED',
  'PAID',
  'APPROVED',
  'ACCEPTED',
]);

const FAILED_STATUSES = new Set([
  'FAILED',
  'FAIL',
  'ERROR',
  'CANCEL',
  'CANCELED',
  'CANCELLED',
  'DECLINED',
  'REJECTED',
  'EXPIRED',
  'TIMEOUT',
  'TIMED_OUT',
  'ABORTED',
  'REFUSED',
]);

const PROCESSING_STATUSES = new Set([
  'PENDING',
  'INITIATED',
  'PROCESSING',
  'QUEUED',
  'AUTHORIZED',
]);

const FAILED_EVENT_TYPES = new Set([
  'CHECKOUT.SESSION.CANCELED',
  'CHECKOUT.SESSION.CANCELLED',
  'CHECKOUT.SESSION.EXPIRED',
  'SECUREPAY.TRANSACTION.CANCELLED',
  'SECUREPAY.TRANSACTION.CANCELED',
  'SECUREPAY.TRANSACTION.EXPIRED',
  'PAYMENT.CANCELLED',
  'PAYMENT.CANCELED',
  'PAYMENT.EXPIRED',
  'PAYMENT.TRANSACTION.FAILED',
  'PAYMENT.TRANSACTION.CANCELLED',
  'PAYMENT.TRANSACTION.CANCELED',
  'PAYMENT.TRANSACTION.EXPIRED',
]);

const SUCCESS_EVENT_TYPES = new Set([
  'PAYMENT.SUCCESS',
  'PAYMENT.SUCCESSFUL',
  'PAYMENT.COMPLETED',
  'SECUREPAY.TRANSACTION.SUCCESSFUL',
  'SECUREPAY.TRANSACTION.COMPLETED',
  'PAYMENT.TRANSACTION.SUCCESS',
  'PAYMENT.TRANSACTION.SUCCESSFUL',
  'CHECKOUT.SESSION.COMPLETED',
  'SECUREPAY.TRANSACTION.FUNDED',
  'SECUREPAY.TRANSACTION.RELEASED',
]);

function normalizeToken(value: unknown): string {
  return String(value ?? '').trim().toUpperCase().replace(/\s+/g, '.');
}

export function normalizePaymentStatus(rawStatus: unknown, eventType?: unknown): InternalPaymentStatus {
  const status = normalizeToken(rawStatus);
  const event = normalizeToken(eventType);

  if (SUCCESS_STATUSES.has(status) || SUCCESS_EVENT_TYPES.has(event)) return 'success';
  if (FAILED_STATUSES.has(status) || FAILED_EVENT_TYPES.has(event)) return 'failed';
  return 'processing';
}

export function isTerminalPaymentStatus(status: unknown): boolean {
  return normalizePaymentStatus(status) !== 'processing';
}

export const PAYMENT_STATUS_SETS = {
  success: SUCCESS_STATUSES,
  failed: FAILED_STATUSES,
  processing: PROCESSING_STATUSES,
} as const;
