/**
 * @fileOverview EataLyft — WhatsApp Ride Triggers
 */

import { sendTemplateMessage } from '../sendMessage';
import { sendAdminAlert } from './adminAlert';
import type { Ride } from '../types';

export async function notifyRideConfirmed(ride: Ride): Promise<void> {
  await sendTemplateMessage({
    to: ride.passenger.phone,
    templateName: 'eatalyft_ride_confirmed',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [
        { type: 'text', text: ride.passenger.name },
        { type: 'text', text: ride.bookingId },
        { type: 'text', text: ride.driver.name },
        { type: 'text', text: ride.driver.phone },
        { type: 'text', text: ride.driver.vehicle.make },
        { type: 'text', text: ride.driver.vehicle.plate },
        { type: 'text', text: ride.pickup },
        { type: 'text', text: ride.destination },
        { type: 'text', text: `${ride.currency} ${ride.estimatedFare}` },
        { type: 'text', text: String(ride.eta) },
      ],
    }],
    relatedService: 'ride',
    relatedId: ride.bookingId,
  });

  await sendAdminAlert({
    serviceType: 'Ride',
    eventType: 'Ride Confirmed',
    referenceId: ride.bookingId,
    userPhone: ride.passenger.phone,
    amount: `${ride.currency} ${ride.estimatedFare}`,
    details: `${ride.pickup} → ${ride.destination}`,
  }).catch(() => {});
}

export async function notifyDriverDetails(ride: Ride): Promise<void> {
  await sendTemplateMessage({
    to: ride.passenger.phone,
    templateName: 'eatalyft_driver_details',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [
        { type: 'text', text: ride.passenger.name },
        { type: 'text', text: ride.driver.name },
        { type: 'text', text: String(ride.driver.rating) },
        { type: 'text', text: ride.driver.vehicle.make },
        { type: 'text', text: ride.driver.vehicle.color },
        { type: 'text', text: ride.driver.vehicle.plate },
        { type: 'text', text: ride.driver.phone },
        { type: 'text', text: ride.bookingId },
      ],
    }],
    relatedService: 'ride',
    relatedId: ride.bookingId,
  });
}
