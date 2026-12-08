/**
 * Mailgun API Integration — Supabase-backed Config + Logs
 *
 * Config priority: Supabase `email_config` table → Environment variables
 * Logs: Written to Supabase `email_logs` table (no Firebase dependency)
 *
 * Sender keys:
 *   verify      → account verification
 *   promotions  → marketing / campaigns
 *   support     → support replies
 *   eatapay     → wallet / payment emails
 *   noreply     → general transactional
 */

import Mailgun from 'mailgun.js';
import FormData from 'form-data';
import {
  type EmailSender,
  type SenderRecord,
  type SendersMap,
  type CustomSenderEntry,
  DEFAULT_SENDERS,
} from './types';
import { claimEmailSend, markEmailSent, releaseEmailClaim } from './idempotency';
import { maskEmail, redactPii } from '@/lib/log-redact';
import { canSendExternalNotification } from '@/lib/environment/notifications';

export type { EmailSender, SenderRecord, SendersMap, CustomSenderEntry };
export { DEFAULT_SENDERS };

// ─── Types ────────────────────────────────────────────────────────────────────

export type EmailPayload = {
  to: string;
  subject: string;
  html: string;
  /** Plain-text alternative (better deliverability; always send with html). */
  text?: string;
  templateName: string;
  from?: string | EmailSender;
  variables?: Record<string, string>;
  metadata?: any;
  /** Mailgun tags (sent as repeated `o:tag`). */
  tags?: string[];
  /** Reply-To address (e.g. support@…). */
  replyTo?: string;
  /** Disable click tracking so ticket links are not rewritten. */
  noClickTracking?: boolean;
  /** Dedupe key: a retry with the same key is suppressed (see ./idempotency). */
  idempotencyKey?: string;
};

type ResolvedConfig = {
  apiKey: string;
  domain: string;
  url: string;
  defaultFrom: string;
  senders: SendersMap;
  customSenders: CustomSenderEntry[];
};

// ─── Config resolution (Supabase-first, env-var fallback) ─────────────────────

async function resolveConfig(): Promise<ResolvedConfig> {
  let supabaseCfg: Record<string, string> = {};
  let supabaseSenders: Partial<SendersMap> = {};
  let customSenders: CustomSenderEntry[] = [];

  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const admin = getAdminClient();
    if (admin) {
      const { data: rows } = await admin
        .from('email_config')
        .select('key, value');
      if (rows) {
        for (const row of rows) {
          supabaseCfg[row.key] = row.value;
        }
        // Parse senders JSON blobs if present
        if (supabaseCfg['mailgun_senders_json']) {
          try { supabaseSenders = JSON.parse(supabaseCfg['mailgun_senders_json']); } catch {}
        }
        if (supabaseCfg['mailgun_custom_senders_json']) {
          try { customSenders = JSON.parse(supabaseCfg['mailgun_custom_senders_json']); } catch {}
        }
      }
    }
  } catch (err: any) {
    console.warn('[Mailgun] Could not read Supabase email_config, using env vars:', err.message);
  }

  const apiKey = supabaseCfg['mailgun_api_key'] || process.env.MAILGUN_API_KEY || '';
  const domain = supabaseCfg['mailgun_domain']  || process.env.MAILGUN_DOMAIN  || '';
  const region = supabaseCfg['mailgun_region']  || process.env.MAILGUN_REGION  || 'us';

  let url: string;
  if (supabaseCfg['mailgun_base_url']) {
    url = supabaseCfg['mailgun_base_url'];
  } else if (region.toLowerCase() === 'eu') {
    url = 'https://api.eu.mailgun.net';
  } else {
    url = 'https://api.mailgun.net';
  }

  const defaultFrom =
    supabaseCfg['mailgun_from_email'] ||
    process.env.MAILGUN_FROM_EMAIL ||
    `EataLyft <noreply@${domain}>`;

  const senders: SendersMap = { ...DEFAULT_SENDERS };
  (Object.keys(DEFAULT_SENDERS) as EmailSender[]).forEach(key => {
    if (supabaseSenders[key]) {
      senders[key] = { ...DEFAULT_SENDERS[key], ...supabaseSenders[key] };
    }
  });

  return { apiKey, domain, url, defaultFrom, senders, customSenders };
}

// ─── Sender address resolution ────────────────────────────────────────────────

export function resolveSender(
  from: string | EmailSender | undefined,
  domain: string,
  defaultFrom: string,
  senders: SendersMap = DEFAULT_SENDERS,
  customSenders: CustomSenderEntry[] = []
): string {
  if (!from) return defaultFrom;

  if (from.includes('@')) {
    const custom = customSenders.find(s => s.email === from && s.active);
    if (custom) return `${custom.displayName} <${from}>`;
    return from;
  }

  const key = from as EmailSender;
  const record = senders[key];
  if (!record) return defaultFrom;
  if (!record.active) return defaultFrom;

  return `${record.displayName} <${key}@${domain}>`;
}

// ─── Variable substitution ────────────────────────────────────────────────────

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function applyVariables(html: string, variables?: Record<string, string>): string {
  if (!variables || Object.keys(variables).length === 0) return html;
  return html.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    return key in variables ? escapeHtml(String(variables[key])) : `{{${key}}}`;
  });
}

export function extractVariables(html: string): string[] {
  const matches = html.match(/\{\{(\w+)\}\}/g) || [];
  return [...new Set(matches.map(m => m.replace(/[{}]/g, '')))];
}

// ─── Log to Supabase ──────────────────────────────────────────────────────────

async function logEmail(entry: {
  recipient: string;
  subject: string;
  template: string;
  from?: string;
  status: 'SENT' | 'FAILED';
  message_id?: string;
  variables?: Record<string, string>;
  metadata?: any;
  error?: string;
  http_status?: number | null;
}) {
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const admin = getAdminClient();
    if (!admin) return;
    await admin.from('email_logs').insert({
      recipient:   entry.recipient,
      subject:     entry.subject,
      template:    entry.template,
      from_addr:   entry.from ?? null,
      status:      entry.status,
      message_id:  entry.message_id ?? null,
      variables:   entry.variables ?? {},
      metadata:    entry.metadata ?? {},
      error:       entry.error ?? null,
      http_status: entry.http_status ?? null,
      created_at:  new Date().toISOString(),
    });
  } catch (logErr: any) {
    console.warn('[Mailgun] Failed to write email log to Supabase:', logErr.message);
  }
}

// ─── Core send function ───────────────────────────────────────────────────────

export async function sendEmail({
  to,
  subject,
  html,
  text,
  templateName,
  from,
  variables,
  metadata,
  tags,
  replyTo,
  noClickTracking,
  idempotencyKey,
}: EmailPayload) {
  if (!canSendExternalNotification({
    userId: metadata?.userId,
    recipient: to,
  })) {
    return { success: false, error: 'STAGING_NOTIFICATION_SUPPRESSED' };
  }
  const releaseClaim = () => (idempotencyKey ? releaseEmailClaim(idempotencyKey) : Promise.resolve());

  // Idempotency guard: a retry with the same key (or a resumed background task
  // racing the original) must not send twice.
  if (idempotencyKey) {
    const decision = await claimEmailSend(idempotencyKey);
    if (decision !== 'fresh') {
      console.log(`[Mailgun] Duplicate send suppressed (${decision}) key=${idempotencyKey} to ${maskEmail(to)}`);
      return { success: true, deduped: true };
    }
  }

  try {
    const activeProvider = (process.env.EMAIL_PROVIDER || 'resend').trim().toLowerCase();
    if (activeProvider === 'resend') {
      const { emailService } = await import('@/lib/email/service');
      const processedHtml = applyVariables(html, variables);
      const tagRecord: Record<string, string> = {};
      if (tags) {
        tags.forEach((t, i) => { tagRecord[`tag_${i}`] = t; });
      }
      const res = await emailService.sendRaw({
        to,
        subject,
        html: processedHtml,
        text,
        replyTo,
        tags: tagRecord,
        metadata: { ...metadata, templateName },
        idempotencyKey,
      });

      if (!res.success) {
        await releaseClaim();
        return { success: false, error: res.error || 'RESEND_SEND_FAILED' };
      }

      await logEmail({
        recipient: to,
        subject,
        template: templateName,
        from: from ? String(from) : undefined,
        status: 'SENT',
        message_id: res.messageId,
        variables: variables || {},
        metadata: metadata || {},
      });

      if (idempotencyKey) await markEmailSent(idempotencyKey);
      return { success: true, id: res.messageId };
    }

    const { apiKey, domain, url, defaultFrom, senders, customSenders } = await resolveConfig();

    if (!apiKey) {
      console.error('[Mailgun] MISSING API KEY — set MAILGUN_API_KEY or configure via Admin > Email Control');
      await releaseClaim();
      return { success: false, error: 'MAILGUN_API_KEY_MISSING' };
    }
    if (!domain) {
      console.error('[Mailgun] MISSING DOMAIN — set MAILGUN_DOMAIN or configure via Admin > Email Control');
      await releaseClaim();
      return { success: false, error: 'MAILGUN_DOMAIN_MISSING' };
    }

    // Disable inactive senders
    if (from && !String(from).includes('@')) {
      const senderKey = from as EmailSender;
      const senderRecord = senders[senderKey];
      if (senderRecord && !senderRecord.active) {
        console.warn(`[Mailgun] Sender "${from}" is disabled. Using default.`);
        from = undefined;
      }
    }
    if (from && String(from).includes('@')) {
      const customSender = customSenders.find(s => s.email === from);
      if (customSender && !customSender.active) {
        console.warn(`[Mailgun] Custom sender "${from}" is inactive. Using default.`);
        from = undefined;
      }
    }

    const fromAddress    = resolveSender(from, domain, defaultFrom, senders, customSenders);
    const processedHtml  = applyVariables(html, variables);

    const mailgun = new Mailgun(FormData);
    const mg      = mailgun.client({ username: 'api', key: apiKey, url });

    console.log(`[Mailgun] Sending "${subject}" → ${maskEmail(to)} from ${fromAddress}`);

    const response = await mg.messages.create(domain, {
      from: fromAddress,
      to:   [to],
      subject,
      html: processedHtml,
      ...(text ? { text } : {}),
      ...(replyTo ? { 'h:Reply-To': replyTo } : {}),
      ...(tags && tags.length ? { 'o:tag': tags } : {}),
      ...(noClickTracking ? { 'o:tracking-clicks': 'no' } : {}),
    });

    console.log(`[Mailgun] OK — message ID: ${response.id}`);

    await logEmail({
      recipient:  to,
      subject,
      template:   templateName,
      from:       fromAddress,
      status:     'SENT',
      message_id: response.id,
      variables:  variables || {},
      metadata:   metadata  || {},
    });

    if (idempotencyKey) await markEmailSent(idempotencyKey);
    return { success: true, id: response.id };

  } catch (error) {
    const err = error as Record<string, any>;
    const status: number | undefined = err?.status || err?.response?.status;
    const body = err?.details || err?.response?.data || err?.message || 'Unknown';
    const safeBody = redactPii(typeof body === 'string' ? body : JSON.stringify(body));

    if (status === 401) {
      console.error('[Mailgun] 401 UNAUTHORIZED — Check API key and region (EU vs US):', safeBody);
    } else if (status === 403) {
      console.error(`[Mailgun] 403 FORBIDDEN — Domain not verified (check SPF/DKIM/MX):`, safeBody);
    } else {
      console.error(`[Mailgun] Send failed (HTTP ${status || 'N/A'}):`, safeBody);
    }

    await logEmail({
      recipient:   to,
      subject,
      template:    templateName,
      status:      'FAILED',
      error:       err.message ?? 'Unknown',
      http_status: status || null,
    });

    // Send failed (not delivered): release the claim so a retry can proceed.
    await releaseClaim();
    return { success: false, error: err.message ?? 'Unknown', status };
  }
}
