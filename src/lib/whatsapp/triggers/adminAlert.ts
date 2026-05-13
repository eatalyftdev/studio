/**
 * @fileOverview EataLyft — WhatsApp Admin Alert Trigger
 * Sends an admin alert for any service event to WHATSAPP_ADMIN_NUMBER.
 */

import { sendTemplateMessage } from '../sendMessage';
import type { AdminAlertParams } from '../types';

export async function sendAdminAlert(params: AdminAlertParams): Promise<void> {
  const adminNumber = process.env.WHATSAPP_ADMIN_NUMBER;
  if (!adminNumber) return;

  await sendTemplateMessage({
    to: adminNumber,
    templateName: 'eatalyft_admin_alert',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [
        { type: 'text', text: params.serviceType },
        { type: 'text', text: params.eventType },
        { type: 'text', text: params.referenceId },
        { type: 'text', text: params.userPhone },
        { type: 'text', text: params.amount ?? 'N/A' },
        { type: 'text', text: new Date().toISOString() },
        { type: 'text', text: params.details },
      ],
    }],
    relatedService: 'admin',
    relatedId: params.referenceId,
  });
}
