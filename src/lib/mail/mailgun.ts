
/**
 * @fileOverview High-Fidelity Mailgun Integration Node.
 * Manages secure communication handshakes and administrative logging.
 */

import Mailgun from 'mailgun.js';
import FormData from 'form-data';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

const API_KEY = process.env.MAILGUN_API_KEY || '';
const DOMAIN = process.env.MAILGUN_DOMAIN || '';
const FROM_EMAIL = process.env.MAILGUN_FROM_EMAIL || `EataLyft <noreply@${DOMAIN}>`;

const mailgun = new Mailgun(FormData);
const mg = mailgun.client({
  username: 'api',
  key: API_KEY,
});

export type EmailPayload = {
  to: string;
  subject: string;
  html: string;
  templateName: string;
  metadata?: any;
};

/**
 * Dispatches an email via the Mailgun grid and records the event in the ecosystem ledger.
 */
export async function sendEmail({ to, subject, html, templateName, metadata }: EmailPayload) {
  if (!API_KEY || !DOMAIN) {
    console.warn("[Mailgun] Credentials latent. Discarding dispatch node for:", to);
    return { success: false, error: "CREDENTIALS_MISSING" };
  }

  try {
    const response = await mg.messages.create(DOMAIN, {
      from: FROM_EMAIL,
      to: [to],
      subject: subject,
      html: html,
    });

    // Administrative Logging Node
    const db = getDb();
    await db.collection('email_logs').add({
      recipient: to,
      subject,
      template: templateName,
      status: 'SENT',
      messageId: response.id,
      metadata: metadata || {},
      timestamp: Timestamp.now()
    });

    console.log(`[Mailgun] Mission Dispatched: ${subject} to ${to}`);
    return { success: true, id: response.id };

  } catch (error: any) {
    console.error("[Mailgun] Dispatch Failure:", error.message);
    
    // Log Failure
    const db = getDb();
    await db.collection('email_logs').add({
      recipient: to,
      subject,
      template: templateName,
      status: 'FAILED',
      error: error.message,
      timestamp: Timestamp.now()
    }).catch(() => {});

    return { success: false, error: error.message };
  }
}
