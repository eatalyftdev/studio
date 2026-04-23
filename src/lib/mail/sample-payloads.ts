/**
 * @fileOverview Sample JSON payloads for each email trigger event.
 *
 * Use these for development, testing, and as a reference for engineers wiring
 * up new event sources. Each sample is a valid request body for:
 *   POST /api/email/triggers
 *   { event: <name>, payload: <sample> }
 */

export const SAMPLE_PAYLOADS = {
  rideBooked: {
    recipientEmail: 'rider@example.com',
    status: 'confirmed' as const,
    userName: 'Marie Tchounkeu',
    bookingId: 'RIDE_8f3a92b1c4d5e6f7',
    pickupLocation: 'Akwa, Douala',
    dropoffLocation: 'Bonapriso, Douala',
    dateTime: 'Apr 23, 2026 · 14:30',
    driverName: 'Patrick N.',
    vehicleDetails: 'Toyota Yaris · LT-1234',
    eta: '4 min',
    totalAmount: 2500,
    paymentMethod: 'EataPay (Wallet)',
    trackingUrl: 'https://eatalyft.cm/ride/RIDE_8f3a92b1c4d5e6f7',
  },

  foodOrdered: {
    recipientEmail: 'foodie@example.com',
    status: 'paid' as const,
    userName: 'Jean-Paul Mbarga',
    bookingId: 'FOOD_a1b2c3d4e5f6',
    restaurantName: 'Saveurs du Wouri',
    orderItems: [
      { name: 'Ndolé Royal',         qty: 1, price: 4500 },
      { name: 'Plantain Frit',       qty: 2, price: 1500 },
      { name: 'Jus de Bissap (1 L)', qty: 1, price: 1200 },
    ],
    deliveryAddress: '12 Rue de la Liberté, Bonanjo, Douala',
    estimatedDeliveryTime: '35 min',
    totalAmount: 7700,
    paymentMethod: 'MTN Mobile Money',
    trackingUrl: 'https://eatalyft.cm/orders/FOOD_a1b2c3d4e5f6',
  },

  parcelCreated: {
    recipientEmail: 'sender@example.com',
    status: 'confirmed' as const,
    userName: 'Sarah Eyenga',
    bookingId: 'PARCEL_z9y8x7w6v5u4',
    referenceCode: 'EL-PR-A7B9C2',
    senderName: 'Sarah Eyenga',
    senderPhone: '+237 6 77 12 34 56',
    receiverName: 'Pierre Talla',
    receiverPhone: '+237 6 99 88 77 66',
    pickupLocation: 'Bali, Bamenda',
    dropoffLocation: 'Akwa, Douala',
    parcelDescription: 'Sealed envelope · 250 g · documents',
    totalAmount: 3500,
    paymentMethod: 'Orange Money',
    trackingUrl: 'https://eatalyft.cm/track/PARCEL_z9y8x7w6v5u4',
  },

  busTicketBooked: {
    recipientEmail: 'passenger@example.com',
    status: 'paid' as const,
    userName: 'Aminata Bello',
    bookingId: 'BUS_q1w2e3r4t5y6',
    referenceCode: 'EL-BUS-K3M9N1',
    busCompany: 'United Express Bus',
    pickupLocation: 'Bamenda Travel Agency',
    dropoffLocation: 'Yaoundé Mvan Terminal',
    departureDateTime: 'Apr 25, 2026 · 06:30',
    seatNumber: ['12A', '12B'],
    totalAmount: 9000,
    paymentMethod: 'EataPay (Wallet)',
    downloadUrl: 'https://eatalyft.cm/history/bus/BUS_q1w2e3r4t5y6',
  },

  walletFunded: {
    recipientEmail: 'wallet-owner@example.com',
    status: 'success' as const,
    userName: 'Daniel Foka',
    transactionId: 'TXN_p0o9i8u7y6t5',
    amount: 25000,
    previousBalance: 4500,
    newBalance: 29500,
    paymentMethod: 'MTN Mobile Money',
    dateTime: 'Apr 23, 2026 · 09:14',
  },
} as const;

export type SamplePayloadKey = keyof typeof SAMPLE_PAYLOADS;
