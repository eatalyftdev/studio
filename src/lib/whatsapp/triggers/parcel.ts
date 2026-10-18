/**
 * @fileOverview EataLyft — WhatsApp Parcel Delivery Triggers
 */

import { sendTemplateMessage } from '../sendMessage';
import { sendAdminAlert } from './adminAlert';
import type { Parcel } from '../types';

export async function notifyParcelConfirmed(parcel: Parcel): Promise<void> {
  await sendTemplateMessage({
    to: parcel.sender.phone,
    templateName: 'eatalyft_parcel_confirmed',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [
        { type: 'text', text: parcel.sender.name },
        { type: 'text', text: parcel.trackingId },
        { type: 'text', text: parcel.recipient.name },
        { type: 'text', text: parcel.recipient.phone },
        { type: 'text', text: parcel.pickupAddress },
        { type: 'text', text: parcel.deliveryAddress },
        { type: 'text', text: parcel.parcelSize },
        { type: 'text', text: parcel.estimatedDelivery },
        { type: 'text', text: parcel.deliveryFee },
      ],
    }],
    relatedService: 'parcel',
    relatedId: parcel.id,
  });

  await sendAdminAlert({
    serviceType: 'Parcel',
    eventType: 'Pickup Confirmed',
    referenceId: parcel.trackingId,
    userPhone: parcel.sender.phone,
    amount: parcel.deliveryFee,
    details: `${parcel.pickupAddress} → ${parcel.deliveryAddress}`,
  }).catch(() => {});
}

export async function notifyParcelDelivered(
  parcel: Pick<Parcel, 'id' | 'trackingId' | 'sender' | 'recipient' | 'deliveryAddress' | 'currency'>,
): Promise<void> {
  await sendTemplateMessage({
    to: parcel.sender.phone,
    templateName: 'eatalyft_parcel_delivered',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [
        { type: 'text', text: parcel.sender.name },
        { type: 'text', text: parcel.trackingId },
        { type: 'text', text: parcel.recipient.name },
        { type: 'text', text: parcel.deliveryAddress },
      ],
    }],
    relatedService: 'parcel',
    relatedId: parcel.id,
  });

  await sendAdminAlert({
    serviceType: 'Parcel',
    eventType: 'Parcel Delivered',
    referenceId: parcel.trackingId,
    userPhone: parcel.sender.phone,
    details: `Delivered to ${parcel.recipient.name} at ${parcel.deliveryAddress}`,
  }).catch(() => {});
}
