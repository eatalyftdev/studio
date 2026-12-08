import { canSendExternalNotification } from '@/lib/environment/notifications';
import {
  type EmailProvider,
  type SendEmailInput,
  type SendEmailResult,
  createEmailProvider,
  validateEmailConfig,
} from './provider';
import {
  checkIdempotency,
  recordPendingDelivery,
  markDeliverySent,
  markDeliveryFailed,
} from './delivery-store';
import {
  type EmailEvent,
  type EventVariablesMap,
  renderEmailTemplate,
} from './templates';

// ── Types ────────────────────────────────────────────────────────────────────

export interface SendTemplateOptions<E extends EmailEvent = EmailEvent> {
  template: E;
  to: string | string[];
  variables: EventVariablesMap[E];
  idempotencyKey?: string;
  tags?: Record<string, string>;
  metadata?: Record<string, string>;
  from?: string;
  replyTo?: string;
}

export interface EmailServiceResult {
  success: boolean;
  provider?: string;
  messageId?: string;
  deduped?: boolean;
  inFlight?: boolean;
  error?: string;
  attempts?: number;
}

// ── Service Implementation ───────────────────────────────────────────────────

export class EmailService {
  private providerInstance: EmailProvider | null = null;
  private maxRetries = 3;

  constructor(customProvider?: EmailProvider) {
    if (customProvider) {
      this.providerInstance = customProvider;
    }
  }

  /**
   * Lazily resolves or returns the configured provider.
   */
  getProvider(): EmailProvider {
    if (!this.providerInstance) {
      const config = validateEmailConfig();
      this.maxRetries = config.maxRetries;
      this.providerInstance = createEmailProvider(config);
    }
    return this.providerInstance;
  }

  /**
   * Set custom provider (useful for testing or dynamic switching).
   */
  setProvider(provider: EmailProvider): void {
    this.providerInstance = provider;
  }

  /**
   * Sends a templated transactional email with idempotency and retry protection.
   * NEVER throws an unhandled exception to protect upstream financial state.
   */
  async send<E extends EmailEvent>(
    options: SendTemplateOptions<E>
  ): Promise<EmailServiceResult> {
    const { template, to, variables, idempotencyKey, tags, metadata, from, replyTo } = options;
    const recipientStr = Array.isArray(to) ? to.join(', ') : to;
    const userId = metadata?.userId;
    if (!canSendExternalNotification({ userId, recipient: recipientStr })) {
      return { success: false, error: 'STAGING_NOTIFICATION_SUPPRESSED' };
    }

    // 1. Idempotency Check
    if (idempotencyKey) {
      try {
        const { decision } = await checkIdempotency(idempotencyKey);
        if (decision === 'sent') {
          return { success: true, deduped: true };
        }
        if (decision === 'in_flight') {
          return { success: true, inFlight: true };
        }
      } catch (checkErr) {
        // If checking idempotency fails, log and proceed with send
        console.warn('[EmailService] Idempotency check warning:', (checkErr as Error).message);
      }
    }

    // 2. Render Template
    let rendered;
    try {
      rendered = renderEmailTemplate(template, variables);
    } catch (renderErr) {
      const msg = renderErr instanceof Error ? renderErr.message : String(renderErr);
      return { success: false, error: `Template render failed: ${msg}` };
    }

    // 3. Resolve Provider
    let provider: EmailProvider;
    try {
      provider = this.getProvider();
    } catch (configErr) {
      const msg = configErr instanceof Error ? configErr.message : String(configErr);
      console.error('[EmailService] Provider resolution failed:', msg);
      if (idempotencyKey) {
        await markDeliveryFailed(idempotencyKey, msg, true);
      }
      return { success: false, error: msg };
    }

    // 4. Record Pending Delivery
    await recordPendingDelivery({
      eventType: template,
      recipient: recipientStr,
      template,
      provider: provider.name,
      idempotencyKey,
      metadata: {
        ...metadata,
        subject: rendered.subject,
      },
    });

    // 5. Retry Loop with Exponential Backoff
    let lastError = 'Unknown send error';
    let attempts = 0;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      attempts = attempt;
      try {
        const result: SendEmailResult = await provider.send({
          to,
          from,
          replyTo,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          tags: {
            event: template,
            ...tags,
          },
          metadata: {
            event: template,
            ...metadata,
          },
          idempotencyKey,
        });

        if (result.accepted) {
          await markDeliverySent(idempotencyKey, result.messageId, provider.name);
          return {
            success: true,
            provider: result.provider,
            messageId: result.messageId,
            attempts,
          };
        }
      } catch (sendErr) {
        lastError = sendErr instanceof Error ? sendErr.message : String(sendErr);
        console.warn(
          `[EmailService] Attempt ${attempt}/${this.maxRetries} failed for ${template} to ${recipientStr}:`,
          lastError
        );

        // Sleep before retry (exponential backoff: 500ms, 1000ms, 2000ms...)
        if (attempt < this.maxRetries) {
          const backoffMs = Math.min(500 * Math.pow(2, attempt - 1), 5000);
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
        }
      }
    }

    // 6. Record Final Failure
    await markDeliveryFailed(idempotencyKey, lastError, true);
    return {
      success: false,
      provider: provider.name,
      error: lastError,
      attempts,
    };
  }

  /**
   * Sends a raw email (subject, html, text) using the configured provider.
   */
  async sendRaw(input: SendEmailInput): Promise<EmailServiceResult> {
    if (!canSendExternalNotification({
      userId: input.metadata?.userId,
      recipient: Array.isArray(input.to) ? input.to.join(', ') : input.to,
    })) {
      return { success: false, error: 'STAGING_NOTIFICATION_SUPPRESSED' };
    }
    try {
      const provider = this.getProvider();
      const result = await provider.send(input);
      return {
        success: result.accepted,
        provider: result.provider,
        messageId: result.messageId,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { success: false, error: msg };
    }
  }
}

// ── Singleton Export ─────────────────────────────────────────────────────────

export const emailService = new EmailService();
