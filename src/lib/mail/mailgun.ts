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
 * Variable substitution: {{variableName}} patterns are replaced from the
 * `variables` map before sending. Safe against injection — variables are
 * HTML-escaped before insertion.
 *
 * Priority for credentials: Firestore config → Environment variables.
 * EU region: set MAILGUN_REGION=eu or configure via Admin > Comms Hub.
 */

import Mailgun from 'mailgun.js';
import FormData from 'form-data';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

// ─── Types ───────────────────────────────────────────────────────────────────

export type EmailSender =
  | 'verify'
  | 'promotions'
  | 'support'
  | 'eatapay'
  | 'noreply';

export type EmailPayload = {
  to: string;
  subject: string;
  html: string;
  templateName: string;
  /** Override the default from-address. Can be full "Name <email>" or EmailSender key. */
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
};

// ─── Config resolution ───────────────────────────────────────────────────────

async function resolveConfig(): Promise<ResolvedConfig> {
  const db = getDb();
  let firestoreConfig: any = null;

  try {
    const snap = await db.doc('system/settings/email/config').get();
    firestoreConfig = snap.data()?.mailgun || null;
  } catch (err: any) {
    console.warn('[Mailgun] Could not read Firestore config, falling back to env vars:', err.message);
  }

  const apiKey = firestoreConfig?.apiKey || process.env.MAILGUN_API_KEY || '';
  const domain = firestoreConfig?.domain || process.env.MAILGUN_DOMAIN || '';
  const region = firestoreConfig?.region || process.env.MAILGUN_REGION || 'us';

  let url: string;
  if (firestoreConfig?.baseUrl) {
    url = firestoreConfig.baseUrl;
  } else if (region.toLowerCase() === 'eu') {
    url = 'https://api.eu.mailgun.net';
  } else {
    url = 'https://api.mailgun.net';
  }

  const defaultFrom =
    firestoreConfig?.fromEmail ||
    process.env.MAILGUN_FROM_EMAIL ||
    `EataLyft <noreply@${domain}>`;

  return { apiKey, domain, url, defaultFrom };
}

// ─── Sender address resolution ───────────────────────────────────────────────

/**
 * Resolves the "from" address.
 * If a full email address is passed (contains @), it is used as-is.
 * If an EmailSender key is passed, it is expanded to `Name <key@domain>`.
 * Falls back to the default from-address from config.
 */
export function resolveSender(
  from: string | EmailSender | undefined,
  domain: string,
  defaultFrom: string
): string {
  if (!from) return defaultFrom;

  // Already a full email address
  if (from.includes('@')) return from;

  const senderMap: Record<EmailSender, string> = {
    verify:     `EataLyft Verify <verify@${domain}>`,
    promotions: `EataLyft Promotions <promotions@${domain}>`,
    support:    `EataLyft Support <support@${domain}>`,
    eatapay:    `EataPay <eatapay@${domain}>`,
    noreply:    `EataLyft <noreply@${domain}>`,
  };

  return senderMap[from as EmailSender] || defaultFrom;
}

// ─── Variable substitution ───────────────────────────────────────────────────

/** HTML-escape a string to prevent variable injection */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Replaces {{variableName}} patterns in the template with values from the map.
 * Variables are HTML-escaped to prevent injection.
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
    const { apiKey, domain, url, defaultFrom } = await resolveConfig();

    if (!apiKey) {
      console.error('[Mailgun] MISSING API KEY — set MAILGUN_API_KEY or configure via Admin > Comms Hub');
      return { success: false, error: 'MAILGUN_API_KEY_MISSING' };
    }
    if (!domain) {
      console.error('[Mailgun] MISSING DOMAIN — set MAILGUN_DOMAIN or configure via Admin > Comms Hub');
      return { success: false, error: 'MAILGUN_DOMAIN_MISSING' };
    }

    const fromAddress = resolveSender(from, domain, defaultFrom);
    const processedHtml = applyVariables(html, variables);

    const mailgun = new Mailgun(FormData);
    const mg = mailgun.client({ username: 'api', key: apiKey, url });

    console.log(`[Mailgun] Sending "${subject}" → ${to} (from: ${fromAddress}) via ${url}`);

    const response = await mg.messages.create(domain, {
      from: fromAddress,
      to: [to],
      subject,
      html: processedHtml,
    });

    console.log(`[Mailgun] Success — ID: ${response.id}`);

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

  } catch (error: any) {
    const status: number | undefined = error?.status || error?.response?.status;
    const body = error?.details || error?.response?.data || error?.message || 'Unknown error';

    if (status === 401) {
      console.error(
        '[Mailgun] 401 UNAUTHORIZED\n' +
        '  1. API key wrong or revoked.\n' +
        '  2. EU domain but MAILGUN_REGION not set to "eu".\n' +
        `  Response: ${JSON.stringify(body)}`
      );
    } else if (status === 403) {
      console.error(`[Mailgun] 403 FORBIDDEN — Domain not verified (SPF/DKIM/MX). Response: ${JSON.stringify(body)}`);
    } else {
      console.error(`[Mailgun] Send failed (HTTP ${status || 'N/A'}):`, body);
    }

    await db.collection('email_logs').add({
      recipient: to,
      subject,
      template: templateName,
      status: 'FAILED',
      error: error.message,
      httpStatus: status || null,
      timestamp: Timestamp.now(),
    }).catch(() => {});

    return { success: false, error: error.message, status };
  }
}
