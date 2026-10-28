import { ResendEmailProvider } from './resend-provider';
import { MailgunEmailProvider } from './mailgun-provider';

// ── Types ────────────────────────────────────────────────────────────────────

export type EmailProviderType = 'resend' | 'mailgun';

export interface SendEmailInput {
  to: string | string[];
  from?: string;
  replyTo?: string;
  subject: string;
  html: string;
  text?: string;
  tags?: Record<string, string>;
  metadata?: Record<string, string>;
  idempotencyKey?: string;
}

export interface SendEmailResult {
  provider: string;
  messageId?: string;
  accepted: boolean;
}

export interface EmailProvider {
  readonly name: string;
  send(input: SendEmailInput): Promise<SendEmailResult>;
}

export interface ResolvedEmailConfig {
  provider: EmailProviderType;
  from: string;
  replyTo: string;
  resendApiKey?: string;
  mailgunApiKey?: string;
  mailgunDomain?: string;
  mailgunBaseUrl: string;
  maxRetries: number;
}

// ── Config Validation ────────────────────────────────────────────────────────

/**
 * Validates and resolves email configuration from environment variables.
 * Fails fast on misconfiguration or missing credentials for the active provider.
 */
export function validateEmailConfig(env = process.env): ResolvedEmailConfig {
  const rawProvider = (env.EMAIL_PROVIDER || 'resend').trim().toLowerCase();
  if (rawProvider !== 'resend' && rawProvider !== 'mailgun') {
    throw new Error(
      `[EmailConfig] Invalid EMAIL_PROVIDER "${rawProvider}". Must be "resend" or "mailgun".`
    );
  }

  const provider = rawProvider as EmailProviderType;
  const from = env.EMAIL_FROM || 'EataLyft <noreply@eatalyft.cm>';
  const replyTo = env.EMAIL_REPLY_TO || 'support@eatalyft.cm';
  const mailgunBaseUrl = env.MAILGUN_BASE_URL || 'https://api.mailgun.net';
  const maxRetries = Number.parseInt(env.EMAIL_MAX_RETRIES || '3', 10) || 3;

  if (provider === 'resend') {
    const resendApiKey = env.RESEND_API_KEY?.trim();
    if (!resendApiKey) {
      throw new Error(
        '[EmailConfig] RESEND_API_KEY is required when EMAIL_PROVIDER is set to "resend".'
      );
    }
    return {
      provider,
      from,
      replyTo,
      resendApiKey,
      mailgunBaseUrl,
      maxRetries,
    };
  }

  // provider === 'mailgun'
  const mailgunApiKey = env.MAILGUN_API_KEY?.trim();
  const mailgunDomain = env.MAILGUN_DOMAIN?.trim();

  if (!mailgunApiKey) {
    throw new Error(
      '[EmailConfig] MAILGUN_API_KEY is required when EMAIL_PROVIDER is set to "mailgun".'
    );
  }
  if (!mailgunDomain) {
    throw new Error(
      '[EmailConfig] MAILGUN_DOMAIN is required when EMAIL_PROVIDER is set to "mailgun".'
    );
  }

  return {
    provider,
    from,
    replyTo,
    mailgunApiKey,
    mailgunDomain,
    mailgunBaseUrl,
    maxRetries,
  };
}

// ── Provider Factory ─────────────────────────────────────────────────────────

export function createEmailProvider(config?: ResolvedEmailConfig): EmailProvider {
  const resolved = config || validateEmailConfig();
  if (resolved.provider === 'resend') {
    return new ResendEmailProvider({
      apiKey: resolved.resendApiKey!,
      defaultFrom: resolved.from,
      defaultReplyTo: resolved.replyTo,
    });
  }

  return new MailgunEmailProvider({
    apiKey: resolved.mailgunApiKey!,
    domain: resolved.mailgunDomain!,
    baseUrl: resolved.mailgunBaseUrl,
    defaultFrom: resolved.from,
    defaultReplyTo: resolved.replyTo,
  });
}
