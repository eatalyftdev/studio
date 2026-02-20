/**
 * @fileOverview High-Fidelity Mailgun Integration Node.
 * Manages secure communication handshakes and administrative logging.
 * Synchronized with Firestore configuration for real-time flexibility.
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

/**
 * Dispatches an email via the Mailgun grid and records the event in the ecosystem ledger.
 * This node prioritizes database configuration over environment variables for dynamic control.
 */
export async function sendEmail({ to, subject, html, templateName, metadata }: EmailPayload) {
  const db = getDb();
  
  try {
    // 1. Synchronize Configuration Manifest
    const configSnap = await db.doc('system/settings/email/config').get();
    const config = configSnap.data();

    // Strategy: Priority 1 (Firestore Config) -> Priority 2 (Env Vars)
    const apiKey = config?.mailgun?.apiKey || process.env.MAILGUN_API_KEY || '';
    const domain = config?.mailgun?.domain || process.env.MAILGUN_DOMAIN || '';
    const fromEmail = config?.mailgun?.fromEmail || process.env.MAILGUN_FROM_EMAIL || `EataLyft <noreply@${domain}>`;

    if (!apiKey || !domain) {
      console.warn("[Mailgun] Credentials latent in both Registry and Environment. Discarding node for:", to);
      return { success: false, error: "CREDENTIALS_MISSING" };
    }

    // 2. Execute Dispatch Handshake
    const mailgun = new Mailgun(FormData);
    const mg = mailgun.client({
      username: 'api',
      key: apiKey,
    });

    const response = await mg.messages.create(domain, {
      from: fromEmail,
      to: [to],
      subject: subject,
      html: html,
    });

    // 3. Administrative Logging Node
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
    
    // Log Failure Manifest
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
