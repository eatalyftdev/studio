import Mailgun from 'mailgun.js';
import FormData from 'form-data';
import type { EmailProvider, SendEmailInput, SendEmailResult } from './provider';

// ── Options ──────────────────────────────────────────────────────────────────

export interface MailgunProviderOptions {
  apiKey: string;
  domain: string;
  baseUrl: string;
  defaultFrom: string;
  defaultReplyTo: string;
}

// ── Implementation ───────────────────────────────────────────────────────────

export class MailgunEmailProvider implements EmailProvider {
  readonly name = 'mailgun';
  private client: ReturnType<InstanceType<typeof Mailgun>['client']>;
  private domain: string;
  private defaultFrom: string;
  private defaultReplyTo: string;

  constructor(options: MailgunProviderOptions) {
    const mailgun = new Mailgun(FormData);
    this.client = mailgun.client({
      username: 'api',
      key: options.apiKey,
      url: options.baseUrl,
    });
    this.domain = options.domain;
    this.defaultFrom = options.defaultFrom;
    this.defaultReplyTo = options.defaultReplyTo;
  }

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const to = Array.isArray(input.to) ? input.to : [input.to];
    const from = input.from || this.defaultFrom;
    const replyTo = input.replyTo || this.defaultReplyTo;

    // Convert tags Record to array of string tags
    const tagList = input.tags
      ? Object.entries(input.tags).map(([k, v]) => `${k}:${v}`)
      : undefined;

    const data: Record<string, any> = {
      from,
      to,
      subject: input.subject,
      html: input.html,
      ...(input.text ? { text: input.text } : {}),
      ...(replyTo ? { 'h:Reply-To': replyTo } : {}),
      ...(tagList && tagList.length ? { 'o:tag': tagList } : {}),
      ...(input.idempotencyKey ? { 'h:X-Idempotency-Key': input.idempotencyKey } : {}),
    };

    if (input.metadata) {
      for (const [k, v] of Object.entries(input.metadata)) {
        data[`v:${k}`] = v;
      }
    }

    try {
      const response = await this.client.messages.create(this.domain, data as any);
      return {
        provider: this.name,
        messageId: response.id,
        accepted: true,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Redact potential API keys or sensitive auth tokens from errors
      const sanitized = msg.replace(/key-[A-Za-z0-9_-]+/g, '[REDACTED_KEY]');
      throw new Error(`[MailgunEmailProvider] ${sanitized}`);
    }
  }
}
