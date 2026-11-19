// ─── Admin alerts for Boxo dead-letter / refund failures ──────────────────
// When a Boxo webhook event cannot be processed (unpaid fulfillment, refund
// failure, dead-letter), we alert the on-call admin via email. This module is
// fire-and-forget: it must never throw back into the webhook handler.

import { logger } from '@/lib/server-logger';

export interface AdminAlertInput {
  code: string;
  orderPaymentId?: string;
  paymentStatus?: string;
  message: string;
  details?: Record<string, unknown>;
}

/**
 * Send an email to the admin team about a Boxo processing failure.
 * Best-effort: failures here are logged and swallowed.
 */
export async function alertAdminFapshiDeadLetter(
  input: AdminAlertInput,
): Promise<void> {
  try {
    const { emailService } = await import('@/lib/email/service');

    // Resolve the admin email: prefer an explicit env var, fall back to the
    // support address so the alert is at least routed to a human.
    const adminEmail =
      process.env.BOXO_ADMIN_EMAIL ||
      process.env.SUPPORT_EMAIL ||
      'support@eatalyft.cm';

    await emailService.send({
      template: 'BOXO_ADMIN_ALERT',
      to: adminEmail,
      variables: {
        recipientName: 'On-call Admin',
        code: input.code,
        orderPaymentId: input.orderPaymentId || 'unknown',
        paymentStatus: input.paymentStatus || 'unknown',
        message: input.message,
        details: JSON.stringify(input.details || {}),
      },
      idempotencyKey: `boxo-admin-alert:${input.code}:${input.orderPaymentId || 'none'}`,
    });
  } catch (err) {
    logger.error('[boxo/alert] admin alert dispatch failed', {
      extra: { code: input.code, error: (err as Error).message },
    });
  }
}