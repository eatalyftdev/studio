/**
 * @fileOverview EataLyft — WhatsApp Bus Booking Triggers
 */

import { sendTemplateMessage } from '../sendMessage';
import { sendAdminAlert } from './adminAlert';
import type { BusBooking } from '../types';

export async function notifyBusBookingConfirmed(booking: BusBooking): Promise<void> {
  await sendTemplateMessage({
    to: booking.passenger.phone,
    templateName: 'eatalyft_bus_booking_confirmed',
    languageCode: 'en',
    components: [{
      type: 'body',
      parameters: [
        { type: 'text', text: booking.passenger.name },
        { type: 'text', text: booking.id },
        { type: 'text', text: booking.busRoute },
        { type: 'text', text: booking.departureTime },
        { type: 'text', text: booking.boardingPoint },
        { type: 'text', text: booking.dropoffPoint },
        { type: 'text', text: booking.seatNumbers },
        { type: 'text', text: booking.totalFare },
        { type: 'text', text: booking.operatorName },
      ],
    }],
    relatedService: 'bus',
    relatedId: booking.id,
  });

  // Awaited (not detached) so it completes within the caller's background task
  // instead of being frozen after the response.
  await sendAdminAlert({
    serviceType: 'Bus',
    eventType: 'Booking Confirmed',
    referenceId: booking.id,
    userPhone: booking.passenger.phone,
    amount: booking.totalFare,
    details: `${booking.busRoute} | Seat(s): ${booking.seatNumbers}`,
  }).catch(() => {});
}
