import { Resend } from 'resend';
import type { EmailProvider, SendEmailInput, SendEmailResult } from './provider';

// ── Options ──────────────────────────────────────────────────────────────────

export interface ResendProviderOptions {
  apiKey: string;
  defaultFrom: string;
  defaultReplyTo: string;
}

// ── Implementation ───────────────────────────────────────────────────────────

export class ResendEmailProvider implements EmailProvider {
  readonly name = 'resend';
  private client: Resend;
  private defaultFrom: string;
  private defaultReplyTo: string;

  constructor(options: ResendProviderOptions) {
    this.client = new Resend(options.apiKey);
    this.defaultFrom = options.defaultFrom;
    this.defaultReplyTo = options.defaultReplyTo;
  }

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const to = Array.isArray(input.to) ? input.to : [input.to];
    const from = input.from || this.defaultFrom;
    const replyTo = input.replyTo || this.defaultReplyTo;

    // Build headers and metadata
    const headers: Record<string, string> = {};
    if (input.idempotencyKey) {
      headers['X-Entity-Ref-ID'] = input.idempotencyKey;
    }

    // Convert tags object to Resend tags array format: [{ name, value }]
    const tags = input.tags
      ? Object.entries(input.tags).map(([name, value]) => ({ name, value }))
      : undefined;

    try {
      const response = await this.client.emails.send({
        from,
        to,
        subject: input.subject,
        html: input.html,
        text: input.text,
        replyTo,
        headers,
        tags,
      });

      if (response.error) {
        throw new Error(response.error.message || 'Resend send failed');
      }

      return {
        provider: this.name,
        messageId: response.data?.id,
        accepted: true,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Ensure raw API keys or secrets are never propagated in error message
      const sanitized = msg.replace(/re_[A-Za-z0-9_-]+/g, '[REDACTED_KEY]');
      throw new Error(`[ResendEmailProvider] ${sanitized}`);
    }
  }
}
