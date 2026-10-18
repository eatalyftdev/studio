/**
 * @fileOverview Event-Driven Email Triggers — EataLyft Horizon
 *
 * Each trigger:
 *   1. Validates required fields (booking confirmed, email present, etc.)
 *   2. Generates dynamic content (incl. QR for bus tickets)
 *   3. Sends via the Mailgun integration with proper from-address mapping
 *   4. Logs success/failure to Supabase (`email_logs` table) — handled by sendEmail
 *
 * Public API:
 *   triggerRideBooked(payload)
 *   triggerFoodOrdered(payload)
 *   triggerParcelCreated(payload)
 *   triggerBusTicketBooked(payload)
 *   triggerWalletFunded(payload)
 *   triggerEmailEvent(eventName, payload)   — dynamic dispatch
 */

import { sendEmail } from './mailgun';
import { templates } from './templates';
import { buildTicketPayload, generateQrDataUrl } from './qr';

// ─── Shared types ────────────────────────────────────────────────────────────

interface BaseEmailContext {
  /** Recipient email address — must be present and look valid */
  recipientEmail: string;
  /** Confirmed booking/payment status — required for the email to fire */
  status?: 'confirmed' | 'paid' | 'completed' | 'success';
}

export type TriggerResult =
  | { success: true; id?: string; skipped?: false }
  | { success: false; error: string; skipped?: boolean };

// ─── Validation helper ──────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_STATUSES = new Set(['confirmed', 'paid', 'completed', 'success']);

function validateBase(ctx: BaseEmailContext, required: Record<string, any>): string | null {
  if (!ctx.recipientEmail || !EMAIL_RE.test(ctx.recipientEmail)) {
    return 'Recipient email is missing or invalid';
  }
  if (ctx.status && !VALID_STATUSES.has(ctx.status)) {
    return `Booking/payment status "${ctx.status}" is not confirmed — email skipped`;
  }
  for (const [key, value] of Object.entries(required)) {
    if (value === undefined || value === null || value === '') {
      return `Missing required field: ${key}`;
    }
  }
  return null;
}

// ─── 🚗 Ride Booked ──────────────────────────────────────────────────────────

export interface RideBookedPayload extends BaseEmailContext {
  userName: string;
  bookingId: string;
  pickupLocation: string;
  dropoffLocation: string;
  dateTime: string;
  driverName?: string;
  vehicleDetails?: string;
  eta?: string;
  totalAmount: number;
  paymentMethod: string;
  trackingUrl?: string;
}

export async function triggerRideBooked(p: RideBookedPayload): Promise<TriggerResult> {
  const err = validateBase(p, {
    userName: p.userName,
    bookingId: p.bookingId,
    pickupLocation: p.pickupLocation,
    dropoffLocation: p.dropoffLocation,
    dateTime: p.dateTime,
    totalAmount: p.totalAmount,
    paymentMethod: p.paymentMethod,
  });
  if (err) {
    console.warn(`[EmailTrigger:rideBooked] ${err}`);
    return { success: false, error: err, skipped: true };
  }

  const result = await sendEmail({
    to: p.recipientEmail,
    subject: `🚗 Ride Confirmed — ${p.pickupLocation} → ${p.dropoffLocation}`,
    html: templates.rideBooked(p),
    templateName: 'rideBooked',
    from: 'noreply',
    metadata: { event: 'rideBooked', bookingId: p.bookingId },
    idempotencyKey: `rideBooked:${p.bookingId}`,
  });
  return result as TriggerResult;
}

// ─── 🍔 Food Ordered ─────────────────────────────────────────────────────────

export interface FoodOrderedPayload extends BaseEmailContext {
  userName: string;
  bookingId: string;
  restaurantName: string;
  orderItems: Array<{ name: string; qty: number; price: number }> | string;
  deliveryAddress: string;
  estimatedDeliveryTime: string;
  totalAmount: number;
  paymentMethod: string;
  trackingUrl?: string;
}

export async function triggerFoodOrdered(p: FoodOrderedPayload): Promise<TriggerResult> {
  const err = validateBase(p, {
    userName: p.userName,
    bookingId: p.bookingId,
    restaurantName: p.restaurantName,
    orderItems: p.orderItems,
    deliveryAddress: p.deliveryAddress,
    estimatedDeliveryTime: p.estimatedDeliveryTime,
    totalAmount: p.totalAmount,
    paymentMethod: p.paymentMethod,
  });
  if (err) {
    console.warn(`[EmailTrigger:foodOrdered] ${err}`);
    return { success: false, error: err, skipped: true };
  }

  const result = await sendEmail({
    to: p.recipientEmail,
    subject: `🍔 Order Confirmed — ${p.restaurantName}`,
    html: templates.foodOrdered(p),
    templateName: 'foodOrdered',
    from: 'noreply',
    metadata: { event: 'foodOrdered', bookingId: p.bookingId },
    idempotencyKey: `foodOrdered:${p.bookingId}`,
  });
  return result as TriggerResult;
}

// ─── 📦 Parcel Created ───────────────────────────────────────────────────────

export interface ParcelCreatedPayload extends BaseEmailContext {
  userName: string;
  bookingId: string;
  referenceCode: string;
  senderName: string;
  senderPhone: string;
  receiverName: string;
  receiverPhone: string;
  pickupLocation: string;
  dropoffLocation: string;
  parcelDescription: string;
  totalAmount: number;
  paymentMethod: string;
  trackingUrl?: string;
}

export async function triggerParcelCreated(p: ParcelCreatedPayload): Promise<TriggerResult> {
  const err = validateBase(p, {
    userName: p.userName,
    bookingId: p.bookingId,
    referenceCode: p.referenceCode,
    senderName: p.senderName,
    receiverName: p.receiverName,
    pickupLocation: p.pickupLocation,
    dropoffLocation: p.dropoffLocation,
    parcelDescription: p.parcelDescription,
    totalAmount: p.totalAmount,
    paymentMethod: p.paymentMethod,
  });
  if (err) {
    console.warn(`[EmailTrigger:parcelCreated] ${err}`);
    return { success: false, error: err, skipped: true };
  }

  const result = await sendEmail({
    to: p.recipientEmail,
    subject: `📦 Parcel Booked — Tracking ${p.referenceCode}`,
    html: templates.parcelCreated(p),
    templateName: 'parcelCreated',
    from: 'noreply',
    metadata: { event: 'parcelCreated', bookingId: p.bookingId, referenceCode: p.referenceCode },
    idempotencyKey: `parcelCreated:${p.bookingId}:${p.referenceCode}`,
  });
  return result as TriggerResult;
}

// ─── 🚌 Bus Ticket Booked (with QR) ──────────────────────────────────────────

export interface BusTicketBookedPayload extends BaseEmailContext {
  userName: string;
  bookingId: string;
  referenceCode: string;
  busCompany: string;
  pickupLocation: string;
  dropoffLocation: string;
  departureDateTime: string;
  seatNumber: string | string[];
  totalAmount: number;
  paymentMethod: string;
  downloadUrl?: string;
  /** Recipient language. The single confirmation is sent in EN or FR. */
  locale?: 'en' | 'fr';
}

export async function triggerBusTicketBooked(p: BusTicketBookedPayload): Promise<TriggerResult> {
  const err = validateBase(p, {
    userName: p.userName,
    bookingId: p.bookingId,
    referenceCode: p.referenceCode,
    busCompany: p.busCompany,
    pickupLocation: p.pickupLocation,
    dropoffLocation: p.dropoffLocation,
    departureDateTime: p.departureDateTime,
    seatNumber: p.seatNumber,
    totalAmount: p.totalAmount,
    paymentMethod: p.paymentMethod,
  });
  if (err) {
    console.warn(`[EmailTrigger:busTicketBooked] ${err}`);
    return { success: false, error: err, skipped: true };
  }

  // Build a structured QR payload that scanners can validate against the boarding API
  const qrPayload = buildTicketPayload({
    bookingId: p.bookingId,
    referenceCode: p.referenceCode,
    passengerName: p.userName,
    seatNumber: p.seatNumber,
    departureDateTime: p.departureDateTime,
    pickupLocation: p.pickupLocation,
    dropoffLocation: p.dropoffLocation,
  });

  let qrCodeDataUrl: string;
  try {
    qrCodeDataUrl = await generateQrDataUrl(qrPayload, { size: 400, level: 'Q' });
  } catch (e: any) {
    console.error('[EmailTrigger:busTicketBooked] QR generation failed:', e.message);
    return { success: false, error: `QR generation failed: ${e.message}` };
  }

  const fr = p.locale === 'fr';
  const subject = fr
    ? `🎫 Votre Billet Bus — ${p.pickupLocation} → ${p.dropoffLocation}`
    : `🎫 Your Bus Ticket — ${p.pickupLocation} → ${p.dropoffLocation}`;

  // One confirmation per ticket: a single configured sender ('noreply') and a
  // single idempotency key so a retry cannot send a second copy.
  const result = await sendEmail({
    to: p.recipientEmail,
    subject,
    html: templates.busTicketBooked({ ...p, qrCodeDataUrl }),
    templateName: 'busTicketBooked',
    from: 'noreply',
    metadata: { event: 'busTicketBooked', bookingId: p.bookingId, referenceCode: p.referenceCode, locale: p.locale ?? 'en' },
    idempotencyKey: `busTicketBooked:${p.bookingId}:${p.referenceCode}`,
  });
  return result as TriggerResult;
}

// ─── 💰 Wallet Funded (EataPay) ──────────────────────────────────────────────

export interface WalletFundedPayload extends BaseEmailContext {
  userName: string;
  transactionId: string;
  amount: number;
  previousBalance: number;
  newBalance: number;
  paymentMethod: string;
  dateTime: string;
}

export async function triggerWalletFunded(p: WalletFundedPayload): Promise<TriggerResult> {
  const err = validateBase(p, {
    userName: p.userName,
    transactionId: p.transactionId,
    amount: p.amount,
    paymentMethod: p.paymentMethod,
    dateTime: p.dateTime,
  });
  if (err) {
    console.warn(`[EmailTrigger:walletFunded] ${err}`);
    return { success: false, error: err, skipped: true };
  }
  if (p.amount <= 0) {
    return { success: false, error: 'Amount must be positive', skipped: true };
  }

  const result = await sendEmail({
    to: p.recipientEmail,
    subject: `💰 Wallet Funded — ₣${p.amount.toLocaleString()}`,
    html: templates.walletFunded(p),
    templateName: 'walletFunded',
    from: 'eatapay',
    metadata: { event: 'walletFunded', transactionId: p.transactionId },
    idempotencyKey: `walletFunded:${p.transactionId}`,
  });
  return result as TriggerResult;
}

// ─── Dynamic dispatch ────────────────────────────────────────────────────────

export type EmailEventName =
  | 'rideBooked'
  | 'foodOrdered'
  | 'parcelCreated'
  | 'busTicketBooked'
  | 'walletFunded';

export async function triggerEmailEvent(
  eventName: EmailEventName,
  payload: any
): Promise<TriggerResult> {
  switch (eventName) {
    case 'rideBooked':       return triggerRideBooked(payload);
    case 'foodOrdered':      return triggerFoodOrdered(payload);
    case 'parcelCreated':    return triggerParcelCreated(payload);
    case 'busTicketBooked':  return triggerBusTicketBooked(payload);
    case 'walletFunded':     return triggerWalletFunded(payload);
    default:
      return { success: false, error: `Unknown email event: ${eventName}` };
  }
}
