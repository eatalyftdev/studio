/**
 * Mailgun API Integration — Multi-Sender + Variable Substitution
 *
 * Supports multiple sending addresses mapped to purpose:
 *   verify@domain      → account verification
 *   promotions@domain  → marketing / campaigns
 *   support@domain     → support replies
 *   eatapay@domain     → wallet / payment emails
 *   noreply@domain     → general transactional
 *
 * Sender display names are configurable via Admin > Email Control > Sender Addresses.
 * Persisted in Firestore at: system/settings/email/senders
 * Variable substitution: {{variableName}} patterns — HTML-escaped before insertion.
 * Priority for credentials: Firestore config → Environment variables.
 */

import Mailgun from 'mailgun.js';
import FormData from 'form-data';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import {
  type EmailSender,
  type SenderRecord,
  type SendersMap,
  type CustomSenderEntry,
  DEFAULT_SENDERS,
} from './types';

export type { EmailSender, SenderRecord, SendersMap, CustomSenderEntry };
export { DEFAULT_SENDERS };

// ─── Types ───────────────────────────────────────────────────────────────────

export type EmailPayload = {
  to: string;
  subject: string;
  html: string;
  templateName: string;
  /** Override from-address. Can be a full "Name <email>" string or an EmailSender key. */
  from?: string | EmailSender;
  /** Handlebars-style {{variable}} substitution map */
  variables?: Record<string, string>;
  metadata?: any;
};

type ResolvedConfig = {
  apiKey: string;
  domain: string;
  url: string;
  defaultFrom: string;
  senders: SendersMap;
  customSenders: CustomSenderEntry[];
};

// ─── Config resolution ───────────────────────────────────────────────────────

async function resolveConfig(): Promise<ResolvedConfig> {
  const db = getDb();
  let firestoreMailgun: any = null;
  let firestoreSenders: Partial<SendersMap> = {};
  let customSenders: CustomSenderEntry[] = [];

  try {
    const [configSnap, sendersSnap, customSnap] = await Promise.all([
      db.doc('system/settings/email/config').get(),
      db.doc('system/settings/email/senders').get(),
      db.doc('system/settings/email/custom_senders').get(),
    ]);
    firestoreMailgun = configSnap.data()?.mailgun || null;
    if (sendersSnap.exists) {
      firestoreSenders = sendersSnap.data() as Partial<SendersMap>;
    }
    if (customSnap.exists) {
      customSenders = (customSnap.data()?.entries || []) as CustomSenderEntry[];
    }
  } catch (err: any) {
    console.warn('[Mailgun] Could not read Firestore config, falling back to env vars:', err.message);
  }

  const apiKey = firestoreMailgun?.apiKey || process.env.MAILGUN_API_KEY || '';
  const domain = firestoreMailgun?.domain || process.env.MAILGUN_DOMAIN || '';
  const region = firestoreMailgun?.region || process.env.MAILGUN_REGION || 'us';

  let url: string;
  if (firestoreMailgun?.baseUrl) {
    url = firestoreMailgun.baseUrl;
  } else if (region.toLowerCase() === 'eu') {
    url = 'https://api.eu.mailgun.net';
  } else {
    url = 'https://api.mailgun.net';
  }

  const defaultFrom =
    firestoreMailgun?.fromEmail ||
    process.env.MAILGUN_FROM_EMAIL ||
    `EataLyft <noreply@${domain}>`;

  // Merge defaults with any Firestore overrides
  const senders: SendersMap = { ...DEFAULT_SENDERS };
  (Object.keys(DEFAULT_SENDERS) as EmailSender[]).forEach(key => {
    if (firestoreSenders[key]) {
      senders[key] = { ...DEFAULT_SENDERS[key], ...firestoreSenders[key] };
    }
  });

  return { apiKey, domain, url, defaultFrom, senders, customSenders };
}

// ─── Sender address resolution ───────────────────────────────────────────────

/**
 * Resolves the "from" address using the loaded sender configs.
 * - Full email address (contains @) → looks up custom sender for display name, then uses as-is
 * - EmailSender key → expanded to "DisplayName <key@domain>" from config
 * - undefined → defaultFrom from mailgun config
 */
export function resolveSender(
  from: string | EmailSender | undefined,
  domain: string,
  defaultFrom: string,
  senders: SendersMap = DEFAULT_SENDERS,
  customSenders: CustomSenderEntry[] = []
): string {
  if (!from) return defaultFrom;

  // If it's a full email address, check custom senders for display name
  if (from.includes('@')) {
    const custom = customSenders.find(s => s.email === from && s.active);
    if (custom) return `${custom.displayName} <${from}>`;
    return from;
  }

  const key = from as EmailSender;
  const record = senders[key];
  if (!record) return defaultFrom;

  return `${record.displayName} <${key}@${domain}>`;
}

// ─── Variable substitution ───────────────────────────────────────────────────

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Replaces {{variableName}} patterns in the template with HTML-escaped values.
 * Unknown variables are left as-is.
 */
export function applyVariables(
  html: string,
  variables?: Record<string, string>
): string {
  if (!variables || Object.keys(variables).length === 0) return html;
  return html.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    return key in variables ? escapeHtml(String(variables[key])) : `{{${key}}}`;
  });
}

/**
 * Extracts all {{variable}} names from an HTML template string.
 */
export function extractVariables(html: string): string[] {
  const matches = html.match(/\{\{(\w+)\}\}/g) || [];
  return [...new Set(matches.map(m => m.replace(/[{}]/g, '')))];
}

// ─── Core send function ───────────────────────────────────────────────────────

export async function sendEmail({
  to,
  subject,
  html,
  templateName,
  from,
  variables,
  metadata,
}: EmailPayload) {
  const db = getDb();

  try {
    const { apiKey, domain, url, defaultFrom, senders, customSenders } = await resolveConfig();

    if (!apiKey) {
      console.error('[Mailgun] MISSING API KEY — configure via Admin > Email Control or set MAILGUN_API_KEY');
      return { success: false, error: 'MAILGUN_API_KEY_MISSING' };
    }
    if (!domain) {
      console.error('[Mailgun] MISSING DOMAIN — configure via Admin > Email Control or set MAILGUN_DOMAIN');
      return { success: false, error: 'MAILGUN_DOMAIN_MISSING' };
    }

    // Check sender is active (if it's a sender key, not a raw address)
    if (from && !from.includes('@')) {
      const senderKey = from as EmailSender;
      const senderRecord = senders[senderKey];
      if (senderRecord && !senderRecord.active) {
        console.warn(`[Mailgun] Sender "${from}" is disabled in Admin > Email Control. Using default.`);
        from = undefined;
      }
    }

    // Check custom sender is active
    if (from && from.includes('@')) {
      const customSender = customSenders.find(s => s.email === from);
      if (customSender && !customSender.active) {
        console.warn(`[Mailgun] Custom sender "${from}" is inactive. Using default.`);
        from = undefined;
      }
    }

    const fromAddress = resolveSender(from, domain, defaultFrom, senders, customSenders);
    const processedHtml = applyVariables(html, variables);

    const mailgun = new Mailgun(FormData);
    const mg = mailgun.client({ username: 'api', key: apiKey, url });

    console.log(`[Mailgun] Sending "${subject}" → ${to} from ${fromAddress} via ${url}`);

    const response = await mg.messages.create(domain, {
      from: fromAddress,
      to: [to],
      subject,
      html: processedHtml,
    });

    console.log(`[Mailgun] OK — message ID: ${response.id}`);

    await db.collection('email_logs').add({
      recipient: to,
      subject,
      template: templateName,
      from: fromAddress,
      status: 'SENT',
      messageId: response.id,
      variables: variables || {},
      metadata: metadata || {},
      timestamp: Timestamp.now(),
    });

    return { success: true, id: response.id };

  } catch (error) {
    const err = error as Record<string, any>;
    const status: number | undefined = err?.status || err?.response?.status;
    const body = err?.details || err?.response?.data || err?.message || 'Unknown';

    if (status === 401) {
      console.error(
        '[Mailgun] 401 UNAUTHORIZED — Possible causes:\n' +
        '  • API key is wrong or revoked\n' +
        '  • Domain was created in EU but region is set to US\n' +
        `  Response: ${JSON.stringify(body)}`
      );
    } else if (status === 403) {
      console.error(`[Mailgun] 403 FORBIDDEN — Domain not verified (check SPF/DKIM/MX). Response: ${JSON.stringify(body)}`);
    } else {
      console.error(`[Mailgun] Send failed (HTTP ${status || 'N/A'}):`, body);
    }

    await db.collection('email_logs').add({
      recipient: to,
      subject,
      template: templateName,
      status: 'FAILED',
      error: err.message ?? 'Unknown',
      httpStatus: status || null,
      timestamp: Timestamp.now(),
    }).catch(() => {});

    return { success: false, error: err.message ?? 'Unknown', status };
  }
}
