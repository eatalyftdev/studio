/**
 * @fileOverview EataLyft — WhatsApp Handyman Service Triggers
 */

import { sendTemplateMessage } from '../sendMessage';
import { sendAdminAlert } from './adminAlert';
import type { HandymanBooking } from '../types';

export async function notifyHandymanConfirmed(booking: HandymanBooking): Promise<void> {
  await sendTemplateMessage({
    to: booking.customer.phone,
    templateName: 'eatalyft_handyman_confirmed',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [
        { type: 'text', text: booking.customer.name },
        { type: 'text', text: booking.id },
        { type: 'text', text: booking.serviceType },
        { type: 'text', text: booking.technician.name },
        { type: 'text', text: booking.technician.phone },
        { type: 'text', text: booking.scheduledDate },
        { type: 'text', text: booking.scheduledTime },
        { type: 'text', text: booking.serviceAddress },
        { type: 'text', text: booking.estimatedCost },
      ],
    }],
    relatedService: 'handyman',
    relatedId: booking.id,
  });

  await sendAdminAlert({
    serviceType: 'Handyman',
    eventType: 'Booking Confirmed',
    referenceId: booking.id,
    userPhone: booking.customer.phone,
    amount: booking.estimatedCost,
    details: `${booking.serviceType} at ${booking.serviceAddress}`,
  }).catch(() => {});
}
