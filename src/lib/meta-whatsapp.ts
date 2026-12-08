/**
 * @fileOverview EataLyft — Meta WhatsApp Cloud API Client (sole transport layer)
 *
 * All outbound WhatsApp messaging now goes exclusively through the Meta Graph API.
 * WAHA self-hosted gateway has been retired.
 *
 * Required env:
 *   WHATSAPP_TOKEN    — long-lived system-user access token
 *   PHONE_NUMBER_ID   — Meta phone-number ID from the developer console
 *
 * All notification messages are in English.
 */

import { canSendExternalNotification } from '@/lib/environment/notifications';

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v19.0';
const GRAPH_URL     = `https://graph.facebook.com/${GRAPH_VERSION}`;

const TOKEN    = () => process.env.WHATSAPP_TOKEN || '';
const PHONE_ID = () => process.env.PHONE_NUMBER_ID || '';

/* ── Types ──────────────────────────────────────────────────────────────────── */

export type WaTemplate =
  | 'orderConfirmed'
  | 'orderDelivered'
  | 'orderCancelled'
  | 'rideAccepted'
  | 'rideCompleted'
  | 'rideCancelled'
  | 'busTicketBooked'
  | 'busTicketCancelled'
  | 'busQrCode'
  | 'parcelBooked'
  | 'otpCode'
  | 'driverJobAlert'
  | 'tripStatusUpdate'
  | 'walletCredited'
  | 'walletDebited'
  | 'walletTopup'
  | 'vendorNewOrder'
  | 'promoCode';

/** Backward-compat alias used by existing callers importing from waha.ts */
export type WahaTemplate = WaTemplate;
/** Alias used by meta-specific callers */
export type MetaTemplate = WaTemplate;

export interface NotificationUser {
  id: string;
  phone?: string;
  email?: string;
}
/** Backward-compat aliases */
export type WahaUser  = NotificationUser;
export type MetaUser  = NotificationUser;

export interface MetaSendResult {
  success: boolean;
  messageId?: string;
  provider: 'meta';
  error?: string;
}
/** Backward-compat alias */
export type WahaSendResult = MetaSendResult;

/* ── Template message builder ───────────────────────────────────────────────── */

type TP = Record<string, string | number>;

export function buildTemplateMessage(template: WaTemplate, p: TP): string {
  switch (template) {

    /* ── Orders ───────────────────────────────────────────────────────────── */
    case 'orderConfirmed':
      return (
        `✅ *Order Confirmed!*\n\n` +
        `Your order *#${p.orderId || ''}* has been confirmed.\n` +
        `💰 Amount: *${p.total || 0} FCFA*\n` +
        `⏱ Estimated time: ${p.eta || '30–45 min'}\n\n` +
        `Thank you for choosing EataLyft! 🍔`
      );
    case 'orderDelivered':
      return (
        `🎉 *Order Delivered!*\n\n` +
        `Your order *#${p.orderId || ''}* has been delivered successfully.\n` +
        `Enjoy your meal! 🍽️\n\n` +
        `Thank you for trusting EataLyft.`
      );
    case 'orderCancelled':
      return (
        `❌ *Order Cancelled*\n\n` +
        `Your order *#${p.orderId || ''}* has been cancelled.\n` +
        `Reason: ${p.reason || 'Not specified'}\n\n` +
        `Contact us if you have any questions.`
      );

    /* ── Rides ────────────────────────────────────────────────────────────── */
    case 'rideAccepted':
      return (
        `🚕 *Driver Assigned!*\n\n` +
        `Your ride has been accepted by *${p.driverName || 'your driver'}*.\n` +
        `🚗 Vehicle: ${p.plate || 'N/A'}\n` +
        `⏱ ETA: ${p.eta || 'a few minutes'}\n\n` +
        `Track your ride in real time on EataLyft.`
      );
    case 'rideCompleted':
      return (
        `✅ *Ride Completed!*\n\n` +
        `Your ride (Ref: ${p.tripId || ''}) is complete.\n` +
        `💰 Amount: *${p.amount || 0} FCFA*\n\n` +
        `Thanks for riding with EataLyft! 🙏`
      );
    case 'rideCancelled':
      return (
        `❌ *Ride Cancelled*\n\n` +
        `Your ride (Ref: ${p.tripId || ''}) has been cancelled.\n` +
        `Reason: ${p.reason || 'Not specified'}\n\n` +
        `You can book a new ride at any time.`
      );

    /* ── Bus ──────────────────────────────────────────────────────────────── */
    case 'busTicketBooked':
      return (
        `🚌 *Ticket Booked!*\n\n` +
        `Your booking is confirmed.\n` +
        `📍 Route: *${p.route || ''}*\n` +
        `📅 Departure: ${p.departure || ''}\n` +
        `💺 Seat(s): ${p.seat || ''}\n` +
        `🎫 Ref: *${p.ref || ''}*\n\n` +
        `Present this reference number at boarding.\n` +
        `Have a great journey with EataLyft Bus! 🌟`
      );
    case 'busTicketCancelled':
      return (
        `❌ *Ticket Cancelled*\n\n` +
        `Your ticket (Ref: ${p.ref || ''}) has been cancelled.\n` +
        `Reason: ${p.reason || 'Not specified'}\n\n` +
        `Contact support for a refund.`
      );
    case 'busQrCode':
      return (
        `🎫 *Your EataLyft Bus Ticket*\n\n` +
        `*${p.route || ''}*\n` +
        `📅 Departure: ${p.departure || ''}\n` +
        `💺 Seat(s): ${p.seat || ''}\n` +
        `👤 Passenger: ${p.passengerName || ''}\n` +
        `🔖 Code: *${p.ref || ''}*\n\n` +
        `${p.ticketUrl ? `🔗 View ticket: ${p.ticketUrl}\n\n` : ''}` +
        `Show this message or your code *${p.ref || ''}* to the boarding agent.\n` +
        `Safe travels! 🚌`
      );

    /* ── Parcel ───────────────────────────────────────────────────────────── */
    case 'parcelBooked':
      return (
        `📦 *Delivery Confirmed!*\n\n` +
        `Your delivery *#${p.parcelId || ''}* has been registered.\n` +
        `📍 Pickup: ${p.pickup || ''}\n` +
        `📍 Drop-off: ${p.dropoff || ''}\n` +
        `💰 Fare: *${p.fare || 0} FCFA*\n` +
        `⏱ ETA: ${p.eta || 'shortly'}\n\n` +
        `Track your parcel on EataLyft.`
      );

    /* ── OTP ──────────────────────────────────────────────────────────────── */
    case 'otpCode':
      return (
        `🔐 *EataLyft Verification Code*\n\n` +
        `Your OTP code: *${p.code || ''}*\n\n` +
        `⏱ Valid for *${p.minutes || '10'} minutes*.\n` +
        `Never share this code with anyone.\n\n` +
        `If you did not request this code, please ignore this message.`
      );

    /* ── Driver job ────────────────────────────────────────────────────────── */
    case 'driverJobAlert':
      return (
        `📦 *New Job Available!*\n\n` +
        `A new delivery is available near you.\n` +
        `📍 Pickup: ${p.pickupAddress || ''}\n` +
        `📏 Distance: ${p.distance || ''}km\n` +
        `💰 Reward: *${p.reward || 0} FCFA*\n\n` +
        `Accept quickly before another agent takes it! ⚡`
      );

    /* ── Trip status ───────────────────────────────────────────────────────── */
    case 'tripStatusUpdate':
      return (
        `🚌 *Trip Update*\n\n` +
        `Status: *${p.status || ''}*\n` +
        `${p.detail ? `Detail: ${p.detail}\n` : ''}` +
        `\nThank you for travelling with EataLyft Bus.`
      );

    /* ── Wallet ────────────────────────────────────────────────────────────── */
    case 'walletCredited':
      return (
        `💰 *EataPay Credited!*\n\n` +
        `Your wallet has been credited with *${p.amount || 0} FCFA*.\n` +
        `💳 New balance: *${p.newBalance || 0} FCFA*\n` +
        `🔖 Ref: ${p.ref || ''}\n\n` +
        `Thank you for using EataPay!`
      );
    case 'walletDebited':
      return (
        `💸 *EataPay Debit*\n\n` +
        `A debit of *${p.amount || 0} FCFA* has been processed.\n` +
        `💳 New balance: *${p.newBalance || 0} FCFA*\n` +
        `🔖 Ref: ${p.ref || ''}\n\n` +
        `If you did not initiate this transaction, contact support immediately.`
      );
    case 'walletTopup':
      return (
        `✅ *EataPay Top-up Confirmed!*\n\n` +
        `Your top-up of *${p.amount || 0} FCFA* has been credited successfully.\n` +
        `💳 New balance: *${p.newBalance || 0} FCFA*\n` +
        `🔖 Ref: ${p.ref || ''}\n` +
        `📱 Via: ${p.provider || 'Mobile Money'}\n\n` +
        `You can now use EataPay to pay for your orders.`
      );

    /* ── Vendor new order ──────────────────────────────────────────────────── */
    case 'vendorNewOrder':
      return (
        `🔔 *New Order!*\n\n` +
        `You have received a new order *#${p.orderId || ''}*.\n` +
        `🍽️ ${p.items ? `Items: ${p.items}` : ''}\n` +
        `💰 Total amount: *${p.total || 0} FCFA*\n` +
        `📍 Delivery: ${p.deliveryAddress || ''}\n` +
        `⏱ Prepare in: ${p.prepTime || '20 min'}\n\n` +
        `Log in to EataLyft to accept or reject the order.`
      );

    /* ── Promo / Campaign ──────────────────────────────────────────────────── */
    case 'promoCode':
      return (
        `🎁 *Special Offer from EataLyft!*\n\n` +
        `${p.message || `Use promo code *${p.code || ''}* to get ${p.discount || ''}% off.`}\n` +
        `${p.expiry ? `⏳ Expires: ${p.expiry}\n` : ''}` +
        `${p.minOrder ? `🛒 Min. order: ${p.minOrder} FCFA\n` : ''}` +
        `\nOrder now on EataLyft! 🚀`
      );

    default:
      return `EataLyft Notification`;
  }
}

/* ── Core API caller ────────────────────────────────────────────────────────── */

export function isMetaConfigured(): boolean {
  return Boolean(TOKEN() && PHONE_ID());
}

async function metaPost<T = unknown>(payload: Record<string, unknown>): Promise<T> {
  const recipient = String(payload.to ?? '').trim();
  if (!canSendExternalNotification({ recipient })) {
    throw new Error('STAGING_NOTIFICATION_SUPPRESSED');
  }
  if (!isMetaConfigured()) {
    throw new Error('Meta WhatsApp not configured: missing WHATSAPP_TOKEN or PHONE_NUMBER_ID');
  }
  const url = `${GRAPH_URL}/${encodeURIComponent(PHONE_ID())}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKEN()}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Meta API ${res.status}: ${txt.slice(0, 300)}`);
  }
  return res.json() as Promise<T>;
}

function extractId(json: any): string | undefined {
  return json?.messages?.[0]?.id;
}

/* ── Public API ─────────────────────────────────────────────────────────────── */

/**
 * Send a plain-text WhatsApp message to a phone number.
 * Phone must be in Cameroon format: 237XXXXXXXXX (no leading +).
 */
export async function sendText(
  phone: string,
  message: string,
): Promise<MetaSendResult> {
  if (!phone || !message) {
    return { success: false, provider: 'meta', error: 'phone and message are required' };
  }
  try {
    const json = await metaPost({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phone,
      type: 'text',
      text: { preview_url: false, body: message },
    });
    return { success: true, provider: 'meta', messageId: extractId(json) };
  } catch (err) {
    return { success: false, provider: 'meta', error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Send an audio message via Meta Cloud API.
 */
export async function sendAudio(
  phone: string,
  audio: { link: string } | { id: string },
): Promise<MetaSendResult> {
  if (!phone) return { success: false, provider: 'meta', error: 'phone is required' };
  try {
    const json = await metaPost({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phone,
      type: 'audio',
      audio,
    });
    return { success: true, provider: 'meta', messageId: extractId(json) };
  } catch (err) {
    return { success: false, provider: 'meta', error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Send a Meta-approved HSM template message.
 * Use for messages outside the 24-hour customer-care window.
 */
export async function sendMetaTemplate(
  phone: string,
  templateName: string,
  languageCode = 'en',
  components: unknown[] = [],
): Promise<MetaSendResult> {
  try {
    const json = await metaPost({
      messaging_product: 'whatsapp',
      to: phone,
      type: 'template',
      template: { name: templateName, language: { code: languageCode }, components },
    });
    return { success: true, provider: 'meta', messageId: extractId(json) };
  } catch (err) {
    return { success: false, provider: 'meta', error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Build a localised English message from a named template and send it.
 * The phone number is taken from user.phone.
 */
export async function sendLocalisedNotification(
  user: NotificationUser,
  template: WaTemplate,
  params: Record<string, string | number>,
): Promise<MetaSendResult> {
  if (!user.phone) {
    return { success: false, provider: 'meta', error: 'user has no phone number' };
  }
  const body = buildTemplateMessage(template, params);
  return sendText(user.phone, body);
}

/**
 * Backward-compat alias for existing callers that imported sendNotificationWhatsApp from waha.ts.
 */
export async function sendNotificationWhatsApp(
  user: NotificationUser,
  template: WaTemplate,
  params: Record<string, string | number>,
): Promise<MetaSendResult> {
  return sendLocalisedNotification(user, template, params);
}

/**
 * Lightweight check: calls GET /{PHONE_ID} to see if the token + phone ID are valid.
 * Returns { ok, phoneNumber, displayPhoneNumber } or { ok: false, error }.
 */
export async function checkMetaStatus(): Promise<{
  ok: boolean;
  configured: boolean;
  phoneNumber?: string;
  displayPhoneNumber?: string;
  qualityRating?: string;
  error?: string;
}> {
  if (!isMetaConfigured()) {
    return { ok: false, configured: false, error: 'WHATSAPP_TOKEN or PHONE_NUMBER_ID not set' };
  }
  try {
    const url = `${GRAPH_URL}/${encodeURIComponent(PHONE_ID())}?fields=display_phone_number,verified_name,quality_rating`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${TOKEN()}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, configured: true, error: `Meta API ${res.status}: ${txt.slice(0, 200)}` };
    }
    const j = await res.json().catch(() => ({}));
    return {
      ok: true,
      configured: true,
      phoneNumber: j.id,
      displayPhoneNumber: j.display_phone_number ?? j.verified_name,
      qualityRating: j.quality_rating,
    };
  } catch (err) {
    return { ok: false, configured: true, error: err instanceof Error ? err.message : String(err) };
  }
}

/* ── Backward-compat: wahaClient alias ─────────────────────────────────────── */
export async function wahaClient(
  phone: string,
  message: string,
): Promise<MetaSendResult> {
  return sendText(phone, message);
}
