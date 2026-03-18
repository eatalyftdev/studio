/**
 * Mailgun API Integration
 * Uses the Mailgun HTTP API (not SMTP) with EU region support.
 * Priority: Firestore config -> Environment variables.
 */

import Mailgun from 'mailgun.js';
import FormData from 'form-data';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export type EmailPayload = {
  to: string;
  subject: string;
  html: string;
  templateName: string;
  metadata?: any;
};

type MailgunConfig = {
  apiKey: string;
  domain: string;
  fromEmail: string;
  url: string;
};

/**
 * Resolves Mailgun configuration from Firestore (priority) or environment variables (fallback).
 * Determines EU vs US endpoint based on MAILGUN_REGION env var or Firestore config.
 */
async function resolveConfig(): Promise<MailgunConfig> {
  const db = getDb();
  let firestoreConfig: any = null;

  try {
    const configSnap = await db.doc('system/settings/email/config').get();
    firestoreConfig = configSnap.data()?.mailgun || null;
  } catch (err: any) {
    console.warn('[Mailgun] Could not read Firestore config, falling back to env vars:', err.message);
  }

  const apiKey = firestoreConfig?.apiKey || process.env.MAILGUN_API_KEY || '';
  const domain = firestoreConfig?.domain || process.env.MAILGUN_DOMAIN || '';
  const region = firestoreConfig?.region || process.env.MAILGUN_REGION || 'us';

  // Resolve the correct API base URL
  // EU customers must use https://api.eu.mailgun.net
  // US customers use https://api.mailgun.net
  let url: string;
  if (firestoreConfig?.baseUrl) {
    url = firestoreConfig.baseUrl;
  } else if (region.toLowerCase() === 'eu') {
    url = 'https://api.eu.mailgun.net';
  } else {
    url = 'https://api.mailgun.net';
  }

  const fromEmail = firestoreConfig?.fromEmail || process.env.MAILGUN_FROM_EMAIL || `noreply@${domain}`;

  console.debug(`[Mailgun] Config resolved — domain: ${domain}, region: ${region}, url: ${url}, from: ${fromEmail}`);

  return { apiKey, domain, fromEmail, url };
}

/**
 * Validates that the "from" email address belongs to the sending domain.
 * Mailgun requires the sender domain to match the verified domain.
 */
function validateFromDomain(fromEmail: string, domain: string): boolean {
  const fromDomain = fromEmail.split('@')[1];
  if (!fromDomain) return false;
  // Allow subdomain matching: e.g. mg.example.com matches example.com
  return fromDomain === domain || fromDomain.endsWith(`.${domain}`) || domain.endsWith(`.${fromDomain}`);
}

/**
 * Sends an email via the Mailgun API and records the event in Firestore.
 */
export async function sendEmail({ to, subject, html, templateName, metadata }: EmailPayload) {
  const db = getDb();

  try {
    const { apiKey, domain, fromEmail, url } = await resolveConfig();

    // Validate credentials exist
    if (!apiKey) {
      console.error('[Mailgun] MISSING API KEY — set MAILGUN_API_KEY secret or configure via Admin > Comms Hub');
      return { success: false, error: 'MAILGUN_API_KEY_MISSING' };
    }
    if (!domain) {
      console.error('[Mailgun] MISSING DOMAIN — set MAILGUN_DOMAIN env var or configure via Admin > Comms Hub');
      return { success: false, error: 'MAILGUN_DOMAIN_MISSING' };
    }

    // Validate from email domain matches sending domain
    if (!validateFromDomain(fromEmail, domain)) {
      console.warn(
        `[Mailgun] DOMAIN MISMATCH — "from" address (${fromEmail}) does not match sending domain (${domain}). ` +
        `Mailgun requires SPF/DKIM to pass for the sending domain. Attempting anyway, but delivery may fail.`
      );
    }

    // Build the Mailgun client with the correct endpoint
    const mailgun = new Mailgun(FormData);
    const mg = mailgun.client({
      username: 'api',
      key: apiKey,
      url,           // EU: https://api.eu.mailgun.net / US: https://api.mailgun.net
    });

    console.log(`[Mailgun] Sending "${subject}" to ${to} via ${url} / domain: ${domain}`);

    const response = await mg.messages.create(domain, {
      from: fromEmail,
      to: [to],
      subject,
      html,
    });

    console.log(`[Mailgun] Success — message ID: ${response.id}`);

    // Log success to Firestore
    await db.collection('email_logs').add({
      recipient: to,
      subject,
      template: templateName,
      status: 'SENT',
      messageId: response.id,
      metadata: metadata || {},
      timestamp: Timestamp.now(),
    });

    return { success: true, id: response.id };

  } catch (error: any) {
    const status: number | undefined = error?.status || error?.response?.status;
    const body = error?.details || error?.response?.data || error?.message || 'Unknown error';

    // Specific diagnosis for Unauthorized errors
    if (status === 401) {
      console.error(
        '[Mailgun] 401 UNAUTHORIZED — Possible causes:\n' +
        '  1. API key is wrong or revoked. Check Mailgun dashboard > API Keys.\n' +
        '  2. Using EU domain but MAILGUN_REGION is not set to "eu" (URL mismatch).\n' +
        '  3. API key does not have send permissions for this domain.\n' +
        `  Raw response: ${JSON.stringify(body)}`
      );
    } else if (status === 403) {
      console.error(
        '[Mailgun] 403 FORBIDDEN — The domain may not be verified. Check SPF, DKIM, and MX records.\n' +
        `  Domain: ${error?.domain || 'unknown'}\n` +
        `  Raw response: ${JSON.stringify(body)}`
      );
    } else {
      console.error(`[Mailgun] Send failed (HTTP ${status || 'N/A'}):`, body);
    }

    // Log failure to Firestore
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
