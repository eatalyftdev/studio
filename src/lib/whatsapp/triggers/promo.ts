/**
 * @fileOverview EataLyft — WhatsApp Promo Code Trigger
 *
 * IMPORTANT: Checks opt-in status before sending. Never sends to opted-out contacts.
 * Marketing messages require explicit opt-in per Meta policy.
 */

import { sendTemplateMessage } from '../sendMessage';
import { canReceiveMarketing } from '../contacts';

interface PromoParams {
  customerPhone: string;
  customerName: string;
  promoCode: string;
  discount: string;
  expiryDate: string;
  serviceType: string;
}

export async function sendPromoCode(params: PromoParams): Promise<void> {
  const allowed = await canReceiveMarketing(params.customerPhone);
  if (!allowed) {
    console.log(`[WA Promo] Skipping — user not opted in or opted out: ${params.customerPhone}`);
    return;
  }

  await sendTemplateMessage({
    to: params.customerPhone,
    templateName: 'eatalyft_promo_code',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [
        { type: 'text', text: params.customerName },
        { type: 'text', text: params.promoCode },
        { type: 'text', text: params.discount },
        { type: 'text', text: params.expiryDate },
        { type: 'text', text: params.serviceType },
      ],
    }],
    relatedService: 'promo',
  });
}
