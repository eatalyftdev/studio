import { emailService } from '@/lib/email/service';
import { resolveTrustedUserProfile } from '@/lib/email/user-resolver';
import { logServerError } from '@/lib/error-logger';

// ── Notification Event Types ─────────────────────────────────────────────────

export enum NotificationEventType {
  PAYMENT_CREATED = 'PAYMENT_CREATED',
  PAYMENT_PENDING = 'PAYMENT_PENDING',
  PAYMENT_SUCCESSFUL = 'PAYMENT_SUCCESSFUL',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  DEPOSIT_SUCCESSFUL = 'DEPOSIT_SUCCESSFUL',
  DEPOSIT_FAILED = 'DEPOSIT_FAILED',
  PAYOUT_CREATED = 'PAYOUT_CREATED',
  PAYOUT_PENDING = 'PAYOUT_PENDING',
  PAYOUT_SUCCESSFUL = 'PAYOUT_SUCCESSFUL',
  PAYOUT_FAILED = 'PAYOUT_FAILED',
  REFUND_CREATED = 'REFUND_CREATED',
  REFUND_SUCCESSFUL = 'REFUND_SUCCESSFUL',
  REFUND_FAILED = 'REFUND_FAILED',
}

// ── Core Notification Dispatcher ─────────────────────────────────────────────

export interface SendNotificationParams {
  userId: string;
  eventType: NotificationEventType;
  reference: string;
  amount?: number | string;
  currency?: string;
  fee?: number | string;
  totalPaid?: number | string;
  destination?: string;
  failureReason?: string;
  service?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Dispatches transactional notifications safely.
 * Non-blocking: failures are logged and will NOT throw or corrupt financial transactions.
 */
export async function sendNotification(params: SendNotificationParams): Promise<void> {
  const {
    userId,
    eventType,
    reference,
    amount,
    currency = 'XAF',
    fee,
    totalPaid,
    destination = 'Compte principal',
    failureReason,
    service = 'PayCore',
    metadata = {},
  } = params;

  try {
    const user = await resolveTrustedUserProfile(userId);
    if (!user.email) {
      console.log(`[PayCore Notifications] No email found for user ${userId}, skipped email dispatch.`);
      return;
    }

    const idempotencyKey = `${eventType.toLowerCase()}:${reference}`;

    switch (eventType) {
      case NotificationEventType.PAYMENT_CREATED:
        await emailService.send({
          template: 'PAYMENT_CREATED',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            service,
          },
          idempotencyKey,
        });
        break;

      case NotificationEventType.PAYMENT_PENDING:
        await emailService.send({
          template: 'PAYMENT_PENDING',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            service,
          },
          idempotencyKey,
        });
        break;

      case NotificationEventType.PAYMENT_SUCCESSFUL:
        await emailService.send({
          template: 'PAYMENT_SUCCESSFUL',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            fee,
            totalPaid,
            service,
          },
          idempotencyKey,
        });
        break;

      case NotificationEventType.PAYMENT_FAILED:
        await emailService.send({
          template: 'PAYMENT_FAILED',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            failureReason,
            service,
          },
          idempotencyKey,
        });
        break;

      case NotificationEventType.DEPOSIT_SUCCESSFUL:
        await emailService.send({
          template: 'DEPOSIT_SUCCESSFUL',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            fee,
            totalPaid,
            updatedBalance: (metadata.updatedBalance as number | string) || undefined,
          },
          idempotencyKey,
        });
        break;

      case NotificationEventType.DEPOSIT_FAILED:
        await emailService.send({
          template: 'DEPOSIT_FAILED',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            failureReason,
          },
          idempotencyKey,
        });
        break;

      case NotificationEventType.PAYOUT_CREATED:
        await emailService.send({
          template: 'PAYOUT_CREATED',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            destination,
          },
          idempotencyKey,
        });
        break;

      case NotificationEventType.PAYOUT_PENDING:
        await emailService.send({
          template: 'PAYOUT_PENDING',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            destination,
          },
          idempotencyKey,
        });
        break;

      case NotificationEventType.PAYOUT_SUCCESSFUL:
        await emailService.send({
          template: 'PAYOUT_SUCCESSFUL',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            fee,
            destination,
          },
          idempotencyKey,
        });
        break;

      case NotificationEventType.PAYOUT_FAILED:
        await emailService.send({
          template: 'PAYOUT_FAILED',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            destination,
            failureReason,
          },
          idempotencyKey,
        });
        break;

      case NotificationEventType.REFUND_CREATED:
      case NotificationEventType.REFUND_SUCCESSFUL:
        await emailService.send({
          template: 'REFUND_SUCCESSFUL',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            originalReference: (metadata.originalReference as string) || undefined,
            reason: (metadata.reason as string) || undefined,
          },
          idempotencyKey,
        });
        break;

      case NotificationEventType.REFUND_FAILED:
        await emailService.send({
          template: 'REFUND_FAILED',
          to: user.email,
          variables: {
            recipientName: user.displayName || undefined,
            amount: amount || 0,
            currency,
            reference,
            reason: failureReason,
          },
          idempotencyKey,
        });
        break;
    }
  } catch (error) {
    logServerError({ title: 'send_notification', userMessage: 'NOTIFICATION_ERROR', rawError: (error as Error).message, extra: { userId, eventType, reference } });
  }
}

// ── Legacy Notification Wrappers (SPEC #20-21) ───────────────────────────────

export async function sendPaymentSuccessNotification(
  userId: string,
  amount: number,
  currency: string,
  reference: string,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  const isDeposit = metadata.service === 'wallet_deposit' || metadata.type === 'deposit';
  await sendNotification({
    userId,
    eventType: isDeposit ? NotificationEventType.DEPOSIT_SUCCESSFUL : NotificationEventType.PAYMENT_SUCCESSFUL,
    reference,
    amount,
    currency,
    fee: (metadata.fee as number) || (metadata.eatalyft_fee as number),
    totalPaid: (metadata.totalPaid as number) || (metadata.gross_amount as number),
    service: (metadata.service as string) || 'PayCore',
    metadata,
  });
}

export async function sendPaymentFailureNotification(
  userId: string,
  reference: string,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  const isDeposit = metadata.service === 'wallet_deposit' || metadata.type === 'deposit';
  await sendNotification({
    userId,
    eventType: isDeposit ? NotificationEventType.DEPOSIT_FAILED : NotificationEventType.PAYMENT_FAILED,
    reference,
    amount: (metadata.amount as number) || 0,
    currency: (metadata.currency as string) || 'XAF',
    failureReason: (metadata.failureReason as string) || (metadata.error as string),
    service: (metadata.service as string) || 'PayCore',
    metadata,
  });
}

export async function sendPayoutSuccessNotification(
  vendorId: string,
  amount: number,
  currency: string,
  reference: string,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  await sendNotification({
    userId: vendorId,
    eventType: NotificationEventType.PAYOUT_SUCCESSFUL,
    reference,
    amount,
    currency,
    fee: (metadata.fee as number) || 0,
    destination: (metadata.destination as string) || (metadata.phoneNumber as string) || 'Compte de retrait',
    metadata,
  });
}

export async function sendPayoutFailureNotification(
  vendorId: string,
  reference: string,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  await sendNotification({
    userId: vendorId,
    eventType: NotificationEventType.PAYOUT_FAILED,
    reference,
    amount: (metadata.amount as number) || 0,
    currency: (metadata.currency as string) || 'XAF',
    destination: (metadata.destination as string) || (metadata.phoneNumber as string) || 'Compte de retrait',
    failureReason: (metadata.failureReason as string) || (metadata.error as string) || 'Transaction rejetée',
    metadata,
  });
}

export async function processPaymentNotifications(
  userId?: string,
  vendorId?: string,
  type: 'collection' | 'disbursement' = 'collection',
  status: 'succeeded' | 'failed' = 'succeeded',
  reference: string = '',
  amount?: number,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  if (type === 'collection') {
    if (userId && reference) {
      if (status === 'succeeded' && amount !== undefined) {
        await sendPaymentSuccessNotification(
          userId,
          amount,
          (metadata.currency as string) || 'XAF',
          reference,
          metadata
        );
      } else if (status === 'failed') {
        await sendPaymentFailureNotification(userId, reference, metadata);
      }
    }
  } else if (type === 'disbursement') {
    if (vendorId && reference) {
      if (status === 'succeeded') {
        await sendPayoutSuccessNotification(
          vendorId,
          amount || 0,
          (metadata.currency as string) || 'XAF',
          reference,
          metadata
        );
      } else if (status === 'failed') {
        await sendPayoutFailureNotification(vendorId, reference, metadata);
      }
    }
  }
}

// ── Specific Event Helpers (SPEC #26) ────────────────────────────────────────

export async function notifyPaymentCreated(userId: string, ref: string, amount: number, currency = 'XAF', service = 'PayCore') {
  return sendNotification({ userId, eventType: NotificationEventType.PAYMENT_CREATED, reference: ref, amount, currency, service });
}

export async function notifyPaymentPending(userId: string, ref: string, amount: number, currency = 'XAF', service = 'PayCore') {
  return sendNotification({ userId, eventType: NotificationEventType.PAYMENT_PENDING, reference: ref, amount, currency, service });
}

export async function notifyPaymentSuccessful(userId: string, ref: string, amount: number, currency = 'XAF', fee?: number, totalPaid?: number, service = 'PayCore') {
  return sendNotification({ userId, eventType: NotificationEventType.PAYMENT_SUCCESSFUL, reference: ref, amount, currency, fee, totalPaid, service });
}

export async function notifyPaymentFailed(userId: string, ref: string, amount: number, reason?: string, currency = 'XAF', service = 'PayCore') {
  return sendNotification({ userId, eventType: NotificationEventType.PAYMENT_FAILED, reference: ref, amount, currency, failureReason: reason, service });
}

export async function notifyDepositSuccessful(userId: string, ref: string, amount: number, fee?: number, totalPaid?: number, currency = 'XAF', updatedBalance?: number) {
  return sendNotification({ userId, eventType: NotificationEventType.DEPOSIT_SUCCESSFUL, reference: ref, amount, currency, fee, totalPaid, metadata: { updatedBalance } });
}

export async function notifyDepositFailed(userId: string, ref: string, amount: number, reason?: string, currency = 'XAF') {
  return sendNotification({ userId, eventType: NotificationEventType.DEPOSIT_FAILED, reference: ref, amount, currency, failureReason: reason });
}

export async function notifyPayoutCreated(vendorId: string, ref: string, amount: number, destination: string, currency = 'XAF') {
  return sendNotification({ userId: vendorId, eventType: NotificationEventType.PAYOUT_CREATED, reference: ref, amount, currency, destination });
}

export async function notifyPayoutPending(vendorId: string, ref: string, amount: number, destination: string, currency = 'XAF') {
  return sendNotification({ userId: vendorId, eventType: NotificationEventType.PAYOUT_PENDING, reference: ref, amount, currency, destination });
}

export async function notifyPayoutSuccessful(vendorId: string, ref: string, amount: number, destination: string, fee?: number, currency = 'XAF') {
  return sendNotification({ userId: vendorId, eventType: NotificationEventType.PAYOUT_SUCCESSFUL, reference: ref, amount, currency, destination, fee });
}

export async function notifyPayoutFailed(vendorId: string, ref: string, amount: number, destination: string, reason?: string, currency = 'XAF') {
  return sendNotification({ userId: vendorId, eventType: NotificationEventType.PAYOUT_FAILED, reference: ref, amount, currency, destination, failureReason: reason });
}

export async function notifyRefundCreated(userId: string, ref: string, amount: number, originalRef?: string, currency = 'XAF') {
  return sendNotification({ userId, eventType: NotificationEventType.REFUND_CREATED, reference: ref, amount, currency, metadata: { originalReference: originalRef } });
}

export async function notifyRefundSuccessful(userId: string, ref: string, amount: number, originalRef?: string, currency = 'XAF') {
  return sendNotification({ userId, eventType: NotificationEventType.REFUND_SUCCESSFUL, reference: ref, amount, currency, metadata: { originalReference: originalRef } });
}

export async function notifyRefundFailed(userId: string, ref: string, amount: number, reason?: string, currency = 'XAF') {
  return sendNotification({ userId, eventType: NotificationEventType.REFUND_FAILED, reference: ref, amount, currency, failureReason: reason });
}