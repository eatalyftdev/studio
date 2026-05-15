/**
 * @fileOverview EataLyft — WhatsApp Template Registry
 *
 * Defines all 10 Meta-approved templates (mirrored in Firestore `whatsapp_templates`).
 * Provides a seed function to populate Firestore and a lookup helper.
 *
 * Template names must exactly match what is registered in Meta Business Manager.
 */

import type { WhatsAppTemplate } from './types';

type TemplateInput = Omit<WhatsAppTemplate, 'id' | 'createdAt' | 'updatedAt'>;

export const TEMPLATE_DEFINITIONS: TemplateInput[] = [
  {
    metaTemplateName: 'eatalyft_promo_code',
    category: 'MARKETING',
    serviceType: 'promo',
    language: 'en',
    headerText: '🎉 Exclusive Offer from EataLyft!',
    bodyText: 'Hi {{1}}, here\'s your special promo code: *{{2}}*\nGet {{3}} off on your next {{5}} booking.\nValid until {{4}}. Don\'t let it expire!',
    footerText: 'EataLyft — Ride. Eat. Live.',
    buttons: [
      { type: 'QUICK_REPLY', text: 'Use Now' },
      { type: 'URL', text: 'Open App', url: 'https://eatalyft.com' },
    ],
    variables: { '1': 'customerName', '2': 'promoCode', '3': 'discount', '4': 'expiryDate', '5': 'serviceType' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_food_order_confirmed',
    category: 'UTILITY',
    serviceType: 'food_order',
    language: 'en',
    headerText: '🍽️ Order Confirmed — EataLyft Food',
    bodyText: 'Hi {{1}}! Your order *#{{2}}* has been confirmed.\n\n🏪 Restaurant: {{3}}\n🛒 Items: {{4}}\n💰 Total: {{5}}\n⏱️ Est. Delivery: {{6}} mins\n📍 Delivering to: {{7}}\n\nWe\'ll notify you when your food is on the way!',
    footerText: 'Track your order in the EataLyft app.',
    buttons: [{ type: 'URL', text: 'Track Order', url: 'https://eatalyft.com/orders/{{2}}' }],
    variables: { '1': 'customerName', '2': 'orderId', '3': 'restaurantName', '4': 'items', '5': 'totalAmount', '6': 'estimatedTime', '7': 'deliveryAddress' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_delivery_agent_assigned',
    category: 'UTILITY',
    serviceType: 'delivery',
    language: 'en',
    headerText: null,
    bodyText: 'Good news {{1}}! Your delivery agent is on the way.\n\nOrder *#{{2}}*:\n🏍️ Agent: {{3}}\n📞 Contact: {{4}}\n🚗 Vehicle: {{6}}\n⏱️ Arriving in: {{7}} mins',
    footerText: 'EataLyft Delivery',
    buttons: [{ type: 'URL', text: 'Live Track', url: 'https://eatalyft.com/track/{{2}}' }],
    variables: { '1': 'customerName', '2': 'orderId', '3': 'agentName', '4': 'agentPhone', '5': 'agentPhoto', '6': 'vehicleInfo', '7': 'estimatedArrival' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_ride_confirmed',
    category: 'UTILITY',
    serviceType: 'ride',
    language: 'en',
    headerText: null,
    bodyText: 'Hi {{1}}! Your ride is confirmed 🚗\n\n📋 Booking: *#{{2}}*\n👤 Driver: {{3}}  |  📞 {{4}}\n🚗 Vehicle: {{5}} — {{6}}\n📍 Pickup: {{7}}\n🏁 Destination: {{8}}\n💰 Est. Fare: {{9}}\n⏱️ Arriving in: {{10}} mins',
    footerText: 'EataLyft Rides',
    buttons: [{ type: 'URL', text: 'Track Driver', url: 'https://eatalyft.com/rides/{{2}}' }],
    variables: { '1': 'passengerName', '2': 'bookingId', '3': 'driverName', '4': 'driverPhone', '5': 'vehicleMake', '6': 'vehiclePlate', '7': 'pickupAddress', '8': 'destination', '9': 'fare', '10': 'estimatedArrival' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_bus_booking_confirmed',
    category: 'UTILITY',
    serviceType: 'bus',
    language: 'en',
    headerText: null,
    bodyText: 'Your bus ticket is booked! 🚌\n\nHi {{1}},\n📋 Ref: *{{2}}*\n🛣️ Route: {{3}}\n🕐 Departure: {{4}}\n📍 Boarding: {{5}}\n📍 Drop-off: {{6}}\n💺 Seat(s): {{7}}\n💰 Total: {{8}}\n🚌 Operator: {{9}}\n\nPlease arrive 15 mins early. Show this message at boarding.',
    footerText: 'EataLyft Bus',
    buttons: [{ type: 'URL', text: 'View Ticket', url: 'https://eatalyft.com/bus/{{2}}' }],
    variables: { '1': 'passengerName', '2': 'bookingRef', '3': 'busRoute', '4': 'departureTime', '5': 'boardingPoint', '6': 'dropoffPoint', '7': 'seatNumbers', '8': 'totalFare', '9': 'operatorName' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_driver_details',
    category: 'UTILITY',
    serviceType: 'ride',
    language: 'en',
    headerText: null,
    bodyText: 'Hi {{1}}, your driver is matched! 🎯\n\n👤 *{{2}}* (⭐ {{3}}/5)\n🚗 {{4}} — {{5}} | {{6}}\n📞 {{7}}\nBooking: *#{{8}}*',
    footerText: 'EataLyft',
    buttons: [
      { type: 'QUICK_REPLY', text: "I'm Ready" },
      { type: 'QUICK_REPLY', text: 'Cancel Ride' },
    ],
    variables: { '1': 'passengerName', '2': 'driverName', '3': 'driverRating', '4': 'vehicleMake', '5': 'vehicleColor', '6': 'vehiclePlate', '7': 'driverPhone', '8': 'bookingId' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_handyman_confirmed',
    category: 'UTILITY',
    serviceType: 'handyman',
    language: 'en',
    headerText: null,
    bodyText: 'Your handyman is booked! 🔧\n\nHi {{1}},\n📋 Booking: *#{{2}}*\n🛠️ Service: {{3}}\n👷 Technician: {{4}}  |  📞 {{5}}\n📅 Scheduled: {{6}} at {{7}}\n📍 Location: {{8}}\n💰 Est. Cost: {{9}}\n\nOur technician will call you 30 mins before arrival.',
    footerText: 'EataLyft Services',
    buttons: [{ type: 'URL', text: 'Manage Booking', url: 'https://eatalyft.com/handyman/{{2}}' }],
    variables: { '1': 'customerName', '2': 'bookingId', '3': 'serviceType', '4': 'technicianName', '5': 'technicianPhone', '6': 'scheduledDate', '7': 'scheduledTime', '8': 'serviceAddress', '9': 'estimatedCost' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_vendor_new_order',
    category: 'UTILITY',
    serviceType: 'vendor',
    language: 'en',
    headerText: null,
    bodyText: '🔔 New Order Alert — EataLyft\n\nHi {{1}},\nYou have a new order!\n\n📋 Order: *#{{2}}*\n👤 Customer: {{3}}\n🛒 Items:\n{{4}}\n💰 Total: {{5}}\n📦 Type: {{6}}\n⏰ Ready by: {{7}}\n\nPlease confirm this order within 5 minutes.',
    footerText: 'EataLyft Vendor Portal',
    buttons: [
      { type: 'QUICK_REPLY', text: 'Accept ✅' },
      { type: 'QUICK_REPLY', text: 'Decline ❌' },
    ],
    variables: { '1': 'vendorName', '2': 'orderId', '3': 'customerName', '4': 'menuItems', '5': 'totalAmount', '6': 'deliveryType', '7': 'scheduledTime' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_parcel_confirmed',
    category: 'UTILITY',
    serviceType: 'parcel',
    language: 'en',
    headerText: null,
    bodyText: 'Parcel pickup confirmed! 📦\n\nHi {{1}},\n📋 Tracking: *{{2}}*\n👤 Recipient: {{3}}  |  📞 {{4}}\n📍 From: {{5}}\n📍 To: {{6}}\n📦 Size: {{7}}\n⏱️ Est. Delivery: {{8}}\n💰 Fee: {{9}}\n\nTrack your parcel in real-time on EataLyft.',
    footerText: 'EataLyft Parcels',
    buttons: [{ type: 'URL', text: 'Track Parcel', url: 'https://eatalyft.com/parcels/{{2}}' }],
    variables: { '1': 'senderName', '2': 'trackingId', '3': 'recipientName', '4': 'recipientPhone', '5': 'pickupAddress', '6': 'deliveryAddress', '7': 'parcelSize', '8': 'estimatedDelivery', '9': 'deliveryFee' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_food_order_delivered',
    category: 'UTILITY',
    serviceType: 'food_order',
    language: 'en',
    headerText: null,
    bodyText: 'Hi {{1}}! Your food has been delivered! 🍽️✅\n\nOrder *#{{2}}* from {{3}} has arrived.\n📍 Delivered to: {{4}}\n💰 Total paid: {{5}}\n\nEnjoy your meal! Rate your experience in the EataLyft app.',
    footerText: 'EataLyft Food',
    buttons: [{ type: 'URL', text: 'Rate Order', url: 'https://eatalyft.com/orders/{{2}}' }],
    variables: { '1': 'customerName', '2': 'orderId', '3': 'restaurantName', '4': 'deliveryAddress', '5': 'totalAmount' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_parcel_delivered',
    category: 'UTILITY',
    serviceType: 'parcel',
    language: 'en',
    headerText: null,
    bodyText: 'Your parcel has been delivered! 📦✅\n\nHi {{1}},\nTracking *{{2}}* is complete.\n👤 Received by: {{3}}\n📍 Delivered to: {{4}}\n\nThank you for choosing EataLyft!',
    footerText: 'EataLyft Parcels',
    buttons: [{ type: 'URL', text: 'View History', url: 'https://eatalyft.com/profile/history' }],
    variables: { '1': 'senderName', '2': 'trackingId', '3': 'recipientName', '4': 'deliveryAddress' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_admin_alert',
    category: 'UTILITY',
    serviceType: 'admin',
    language: 'en',
    headerText: null,
    bodyText: '⚠️ EataLyft Admin Alert\n\nService: *{{1}}*\nEvent: {{2}}\nRef: #{{3}}\nUser: {{4}}\nAmount: {{5}}\nTime: {{6}}\n\nDetails: {{7}}',
    footerText: 'EataLyft Admin System',
    buttons: null,
    variables: { '1': 'serviceType', '2': 'eventType', '3': 'referenceId', '4': 'userPhone', '5': 'amount', '6': 'timestamp', '7': 'details' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
  {
    metaTemplateName: 'eatalyft_optin_confirm',
    category: 'UTILITY',
    serviceType: 'admin',
    language: 'en',
    headerText: null,
    bodyText: 'Welcome {{1}}! You\'re now subscribed to EataLyft WhatsApp notifications. Reply STOP at any time to unsubscribe.',
    footerText: 'EataLyft',
    buttons: null,
    variables: { '1': 'customerName' },
    isActive: true,
    approvalStatus: 'PENDING',
  },
];

/** Look up template definition by Meta template name. */
export function getTemplateDefinition(metaTemplateName: string): TemplateInput | undefined {
  return TEMPLATE_DEFINITIONS.find(t => t.metaTemplateName === metaTemplateName);
}

/**
 * Seed all template definitions into Firestore `whatsapp_templates`.
 * Safe to call multiple times (uses merge). Call from an admin endpoint or migration script.
 */
export async function seedTemplates(): Promise<{ seeded: number; errors: string[] }> {
  const errors: string[] = [];
  let seeded = 0;

  try {
    const { getAdminFirestore, isAdminConfigured } = await import('@/lib/firebase-admin');
    if (!isAdminConfigured()) return { seeded: 0, errors: ['Firebase not configured'] };
    const { Timestamp } = await import('firebase-admin/firestore');
    const { v4: uuid } = await import('uuid');
    const db = getAdminFirestore();
    if (!db) return { seeded: 0, errors: ['Firestore not initialized'] };

    for (const template of TEMPLATE_DEFINITIONS) {
      try {
        const snap = await db.collection('whatsapp_templates')
          .where('metaTemplateName', '==', template.metaTemplateName)
          .limit(1)
          .get();

        if (snap.empty) {
          const now = Timestamp.now();
          await db.collection('whatsapp_templates').doc(uuid()).set({
            ...template, createdAt: now, updatedAt: now,
          });
        }
        seeded++;
      } catch (e) {
        errors.push(`${template.metaTemplateName}: ${String(e)}`);
      }
    }
  } catch (e) {
    errors.push(String(e));
  }

  return { seeded, errors };
}

/** Fetch all active templates from Firestore. */
export async function getActiveTemplates(serviceType?: string): Promise<WhatsAppTemplate[]> {
  try {
    const { getAdminFirestore, isAdminConfigured } = await import('@/lib/firebase-admin');
    if (!isAdminConfigured()) return TEMPLATE_DEFINITIONS.map((t, i) => ({ ...t, id: String(i), createdAt: new Date(), updatedAt: new Date() }));
    const db = getAdminFirestore();
    if (!db) return TEMPLATE_DEFINITIONS.map((t, i) => ({ ...t, id: String(i), createdAt: new Date(), updatedAt: new Date() }));
    let q = db.collection('whatsapp_templates').where('isActive', '==', true);
    if (serviceType) q = q.where('serviceType', '==', serviceType) as any;
    const snap = await q.get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() })) as WhatsAppTemplate[];
  } catch {
    return TEMPLATE_DEFINITIONS.map((t, i) => ({ ...t, id: String(i), createdAt: new Date(), updatedAt: new Date() }));
  }
}
