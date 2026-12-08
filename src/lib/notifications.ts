/**
 * @fileOverview EataLyft Horizon — Unified Notification Dispatcher
 *
 * notifyUser() is the single entry point for all user-facing notifications.
 * WhatsApp channel is now exclusively served by Meta Cloud API (no WAHA).
 * Each outgoing WhatsApp message is persisted to the CRM for admin visibility.
 *
 * Channels fan out independently — one failure never blocks another.
 *
 * @example
 *   await notifyUser(user, ['whatsapp','fcm','email'], NotificationEvent.ORDER_CONFIRMED, { orderId, total, eta });
 */

import {
  sendLocalisedNotification,
  type WaTemplate,
  type NotificationUser,
} from '@/lib/meta-whatsapp';
import { logger } from '@/lib/server-logger';
import { redactPii } from '@/lib/log-redact';
import { canSendExternalNotification } from '@/lib/environment/notifications';

/* ── Event Enum ─────────────────────────────────────────────────────────────── */

export enum NotificationEvent {
  ORDER_CONFIRMED      = 'ORDER_CONFIRMED',
  ORDER_DELIVERED      = 'ORDER_DELIVERED',
  ORDER_CANCELLED      = 'ORDER_CANCELLED',
  RIDE_ACCEPTED        = 'RIDE_ACCEPTED',
  RIDE_COMPLETED       = 'RIDE_COMPLETED',
  RIDE_CANCELLED       = 'RIDE_CANCELLED',
  BUS_TICKET_BOOKED    = 'BUS_TICKET_BOOKED',
  BUS_TICKET_CANCELLED = 'BUS_TICKET_CANCELLED',
  BUS_QR_CODE          = 'BUS_QR_CODE',
  PARCEL_BOOKED        = 'PARCEL_BOOKED',
  DRIVER_JOB_ALERT     = 'DRIVER_JOB_ALERT',
  TRIP_STATUS_UPDATE   = 'TRIP_STATUS_UPDATE',
  WALLET_CREDITED      = 'WALLET_CREDITED',
  WALLET_DEBITED       = 'WALLET_DEBITED',
  WALLET_TOPUP         = 'WALLET_TOPUP',
  KYC_VERIFIED         = 'KYC_VERIFIED',
  KYC_REJECTED         = 'KYC_REJECTED',
  KYC_IN_REVIEW        = 'KYC_IN_REVIEW',
  OTP_CODE             = 'OTP_CODE',
  PROMO_CODE           = 'PROMO_CODE',
  VENDOR_NEW_ORDER     = 'VENDOR_NEW_ORDER',
  /** Security: a session was created from a device we have not seen before. */
  NEW_DEVICE_LOGIN     = 'NEW_DEVICE_LOGIN',
}

export type NotificationChannel = 'whatsapp' | 'fcm' | 'email';

/* ── Event → WhatsApp template mapping ─────────────────────────────────────── */

const EVENT_TO_TEMPLATE: Partial<Record<NotificationEvent, WaTemplate>> = {
  [NotificationEvent.ORDER_CONFIRMED]:      'orderConfirmed',
  [NotificationEvent.ORDER_DELIVERED]:      'orderDelivered',
  [NotificationEvent.ORDER_CANCELLED]:      'orderCancelled',
  [NotificationEvent.RIDE_ACCEPTED]:        'rideAccepted',
  [NotificationEvent.RIDE_COMPLETED]:       'rideCompleted',
  [NotificationEvent.RIDE_CANCELLED]:       'rideCancelled',
  [NotificationEvent.BUS_TICKET_BOOKED]:    'busTicketBooked',
  [NotificationEvent.BUS_TICKET_CANCELLED]: 'busTicketCancelled',
  [NotificationEvent.BUS_QR_CODE]:          'busQrCode',
  [NotificationEvent.PARCEL_BOOKED]:        'parcelBooked',
  [NotificationEvent.DRIVER_JOB_ALERT]:     'driverJobAlert',
  [NotificationEvent.TRIP_STATUS_UPDATE]:   'tripStatusUpdate',
  [NotificationEvent.WALLET_CREDITED]:      'walletCredited',
  [NotificationEvent.WALLET_DEBITED]:       'walletDebited',
  [NotificationEvent.WALLET_TOPUP]:         'walletTopup',
  [NotificationEvent.OTP_CODE]:             'otpCode',
  [NotificationEvent.PROMO_CODE]:           'promoCode',
  [NotificationEvent.VENDOR_NEW_ORDER]:     'vendorNewOrder',
};

/* ── FCM push content per event ─────────────────────────────────────────────── */

type FcmContent = { title: string; body: string };

function buildFcmContent(event: NotificationEvent, p: Record<string, string | number>): FcmContent {
  switch (event) {
    case NotificationEvent.ORDER_CONFIRMED:
      return { title: '✅ Commande Confirmée', body: `Commande #${p.orderId || ''} — ${p.total || 0} FCFA` };
    case NotificationEvent.ORDER_DELIVERED:
      return { title: '🎉 Livraison Effectuée', body: `Commande #${p.orderId || ''} livrée avec succès!` };
    case NotificationEvent.ORDER_CANCELLED:
      return { title: '❌ Commande Annulée', body: `Commande #${p.orderId || ''} annulée.` };
    case NotificationEvent.RIDE_ACCEPTED:
      return { title: '🚕 Pilote Assigné', body: `${p.driverName || 'Votre pilote'} arrive (${p.eta || ''})` };
    case NotificationEvent.RIDE_COMPLETED:
      return { title: '✅ Course Terminée', body: `Montant: ${p.amount || 0} FCFA` };
    case NotificationEvent.RIDE_CANCELLED:
      return { title: '❌ Course Annulée', body: `Raison: ${p.reason || 'Non spécifiée'}` };
    case NotificationEvent.BUS_TICKET_BOOKED:
      return { title: '🚌 Billet Confirmé', body: `${p.route || ''} · Siège ${p.seat || ''}` };
    case NotificationEvent.BUS_TICKET_CANCELLED:
      return { title: '❌ Billet Annulé', body: `Réf: ${p.ref || ''}` };
    case NotificationEvent.BUS_QR_CODE:
      return { title: '🎫 Votre Billet Bus', body: `Code: ${p.ref || ''} · ${p.route || ''}` };
    case NotificationEvent.PARCEL_BOOKED:
      return { title: '📦 Livraison Confirmée', body: `Colis #${p.parcelId || ''} · ${p.fare || 0} FCFA` };
    case NotificationEvent.DRIVER_JOB_ALERT:
      return { title: '📦 Nouvelle Mission', body: `${p.pickupAddress || ''} — ${p.reward || 0} FCFA` };
    case NotificationEvent.TRIP_STATUS_UPDATE:
      return { title: '🚌 Statut du Voyage', body: `${p.status || ''}: ${p.detail || ''}` };
    case NotificationEvent.WALLET_CREDITED:
      return { title: '💰 EataPay Crédité', body: `+${p.amount || 0} FCFA · Solde: ${p.newBalance || 0} FCFA` };
    case NotificationEvent.WALLET_DEBITED:
      return { title: '💸 Débit EataPay', body: `-${p.amount || 0} FCFA · Solde: ${p.newBalance || 0} FCFA` };
    case NotificationEvent.WALLET_TOPUP:
      return { title: '✅ Recharge Confirmée', body: `+${p.amount || 0} FCFA via ${p.provider || 'MoMo'} · Solde: ${p.newBalance || 0} FCFA` };
    case NotificationEvent.OTP_CODE:
      return { title: '🔐 Code de Vérification', body: `Votre OTP: ${p.code || ''}` };
    case NotificationEvent.PROMO_CODE:
      return { title: '🎁 Offre Spéciale!', body: p.message ? String(p.message) : `Code: ${p.code || ''} — ${p.discount || ''}% de réduction` };
    case NotificationEvent.VENDOR_NEW_ORDER:
      return { title: '🔔 Nouvelle Commande!', body: `Commande #${p.orderId || ''} — ${p.total || 0} FCFA` };
    case NotificationEvent.KYC_VERIFIED:
      return { title: '✅ Identité Vérifiée', body: 'Votre vérification Eatalyft est approuvée. Les limites sont levées.' };
    case NotificationEvent.KYC_REJECTED:
      return { title: '❌ Vérification Refusée', body: 'Votre vérification a été refusée. Vous pouvez réessayer depuis votre profil.' };
    case NotificationEvent.KYC_IN_REVIEW:
      return { title: '🔍 Vérification en Cours', body: 'Vos documents sont en cours de révision. Nous vous notifierons.' };
    default:
      return { title: 'EataLyft', body: 'Nouvelle notification' };
  }
}

/* ── Logging ────────────────────────────────────────────────────────────────── */

interface LogEntry {
  userId: string;
  event: string;
  channel: NotificationChannel;
  status: 'sent' | 'failed';
  provider: string;
  messageId?: string;
  error?: string;
  params: Record<string, unknown>;
  createdAt: FirebaseFirestore.Timestamp;
}

/**
 * Drop `undefined` fields before a Firestore write. The Admin SDK rejects
 * `undefined` values ("Cannot use 'undefined' as a Firestore value") unless
 * `ignoreUndefinedProperties` is set on the instance; we do both so an audit
 * write never fails because an optional field (`messageId`, `error`) is absent.
 */
export function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) out[key] = value;
  }
  return out as Partial<T>;
}

async function writeLog(entry: LogEntry): Promise<string | null> {
  try {
    const { getDb } = await import('@/ai/firebase');
    const { Timestamp } = await import('firebase-admin/firestore');
    const db = getDb();
    if (!db) return null;
    const ref = db.collection('notification_logs').doc();
    // A failed send always records a reason — never `error: undefined`.
    const withReason: LogEntry =
      entry.status === 'failed' ? { ...entry, error: entry.error ?? 'UNKNOWN' } : entry;
    await ref.set({ ...stripUndefined(withReason as unknown as Record<string, unknown>), createdAt: Timestamp.now() });
    return ref.id;
  } catch (err) {
    logger.warn('[Notifications] Failed to write log', { extra: { error: redactPii((err as Error).message) } });
    return null;
  }
}

/* ── Channel Dispatchers ────────────────────────────────────────────────────── */

async function dispatchWhatsApp(
  user: NotificationUser,
  event: NotificationEvent,
  params: Record<string, string | number>
): Promise<void> {
  const template = EVENT_TO_TEMPLATE[event];
  if (!template) {
    await writeLog({ userId: user.id, event, channel: 'whatsapp', status: 'failed', provider: 'meta', error: 'No template for event', params, createdAt: null as any });
    return;
  }

  const result = await sendLocalisedNotification(user, template, params);

  /* Persist outgoing message to CRM so admins can see it. Awaited so it runs
     inside the request/background scope instead of being frozen detached. */
  if (user.phone) {
    try {
      const [crm, wa] = await Promise.all([
        import('@/lib/whatsapp-crm'),
        import('@/lib/meta-whatsapp'),
      ]);
      const text = wa.buildTemplateMessage(template, params);
      await crm.saveOutgoingMessage({
        wa_id:   user.phone,
        wam_id:  result.messageId ?? null,
        type:    'text',
        text,
        status:  result.success ? 'sent' : 'failed',
      });
    } catch { /* CRM mirror is best-effort */ }
  }

  await writeLog({
    userId:    user.id,
    event,
    channel:   'whatsapp',
    status:    result.success ? 'sent' : 'failed',
    provider:  'meta',
    messageId: result.messageId,
    error:     result.error,
    params,
    createdAt: null as any,
  });
}

async function dispatchFcm(
  user: NotificationUser & { fcmTokens?: string[] },
  event: NotificationEvent,
  params: Record<string, string | number>
): Promise<void> {
  const { title, body } = buildFcmContent(event, params);

  try {
    const { sendToMultipleTokens } = await import('@/ai/notifications');
    const tokens: string[] = user.fcmTokens ?? [];

    if (tokens.length === 0) {
      await writeLog({ userId: user.id, event, channel: 'fcm', status: 'failed', provider: 'fcm', error: 'NO_TOKENS', params, createdAt: null as any });
      return;
    }

    const result = await sendToMultipleTokens({
      tokens,
      title,
      body,
      data: { event, ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) },
    });

    await writeLog({
      userId:    user.id,
      event,
      channel:   'fcm',
      status:    result.success ? 'sent' : 'failed',
      provider:  'fcm',
      error:     result.success ? undefined : (result.error ?? 'FCM_FAILED'),
      params,
      createdAt: null as any,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    await writeLog({ userId: user.id, event, channel: 'fcm', status: 'failed', provider: 'fcm', error: msg, params, createdAt: null as any });
  }
}

async function dispatchEmail(
  user: NotificationUser & { email?: string },
  event: NotificationEvent,
  params: Record<string, string | number>
): Promise<void> {
  const { title, body } = buildFcmContent(event, params);

  if (!user.email) {
    await writeLog({ userId: user.id, event, channel: 'email', status: 'failed', provider: 'email-service', error: 'NO_EMAIL', params, createdAt: null as any });
    return;
  }

  try {
    const { emailService } = await import('@/lib/email/service');
    const result = await emailService.sendRaw({
      to:      user.email,
      subject: title,
      html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px">
        <h2 style="color:#e11d48">${title}</h2>
        <p style="color:#374151;line-height:1.6">${body.replace(/\n/g, '<br/>')}</p>
        <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"/>
        <p style="color:#9ca3af;font-size:12px">EataLyft Technologies Ltd · Cameroun</p>
      </div>`,
      text: `${title}\n\n${body}\n\nEataLyft Technologies Ltd · Cameroun`,
      metadata: { userId: user.id, event },
    });
    const providerName = result.provider || 'email-service';
    if (result.success) {
      await writeLog({ userId: user.id, event, channel: 'email', status: 'sent', provider: providerName, messageId: result.messageId, params, createdAt: null as any });
    } else {
      await writeLog({ userId: user.id, event, channel: 'email', status: 'failed', provider: providerName, error: result.error || 'SEND_FAILED', params, createdAt: null as any });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    await writeLog({ userId: user.id, event, channel: 'email', status: 'failed', provider: 'email-service', error: msg, params, createdAt: null as any });
  }
}

/* ── Main Dispatcher ────────────────────────────────────────────────────────── */

export type FullUser = NotificationUser & { email?: string; fcmTokens?: string[] };

/** Backward-compat alias */
export type WahaUser = FullUser;

/**
 * Dispatches a notification over one or more channels.
 * Each channel fires independently — one failure never blocks others.
 *
 * @param user     — must have { id }; phone/email/fcmTokens are optional
 * @param channels — channels to use in parallel
 * @param event    — typed notification event
 * @param params   — template / push parameters
 * @returns Promise that resolves when all channels have settled
 * @throws Never — all errors are logged internally
 */
export async function notifyUser(
  user: FullUser,
  channels: NotificationChannel[],
  event: NotificationEvent,
  params: Record<string, string | number>
): Promise<void> {
  if (!canSendExternalNotification({ userId: user.id, recipient: user.phone || user.email })) {
    logger.info('[Notifications] Staging outbound notification suppressed', {
      extra: { userId: user.id, event, channels },
    });
    return;
  }

  const dispatchers: Promise<void>[] = [];

  for (const ch of channels) {
    switch (ch) {
      case 'whatsapp':
        if (user.phone) {
          dispatchers.push(
            dispatchWhatsApp(user, event, params).catch((e: Error) => {
              logger.warn('[Notifications] WhatsApp dispatch error', { extra: { error: e.message, userId: user.id, event } });
            })
          );
        }
        break;
      case 'fcm':
        dispatchers.push(
          dispatchFcm(user, event, params).catch((e: Error) => {
            logger.warn('[Notifications] FCM dispatch error', { extra: { error: e.message, userId: user.id, event } });
          })
        );
        break;
      case 'email':
        dispatchers.push(
          dispatchEmail(user, event, params).catch((e: Error) => {
            logger.warn('[Notifications] Email dispatch error', { extra: { error: e.message, userId: user.id, event } });
          })
        );
        break;
    }
  }

  await Promise.allSettled(dispatchers);
}

/* ── User Fetcher Helper ─────────────────────────────────────────────────────── */

/**
 * Fetches a minimal FullUser from Firestore for use with notifyUser().
 * Checks `users`, `drivers`, `vendors`, and `delivery_agents` collections.
 */
export async function fetchUserForNotification(userId: string): Promise<FullUser | null> {
  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return null;

    const collections = ['users', 'drivers', 'vendors', 'delivery_agents'];
    for (const col of collections) {
      const snap = await db.collection(col).doc(userId).get();
      if (!snap.exists) continue;

      const d = snap.data()!;
      const fcmTokens: string[] = [];
      if (d.fcmToken)                           fcmTokens.push(d.fcmToken);
      if (Array.isArray(d.fcmTokens))           d.fcmTokens.forEach((t: string) => { if (t) fcmTokens.push(t); });

      return {
        id:        userId,
        phone:     d.phone || d.phoneNumber || undefined,
        email:     d.email || undefined,
        fcmTokens: [...new Set(fcmTokens)],
      };
    }
    return null;
  } catch {
    return null;
  }
}

/* ── Convenience helpers ─────────────────────────────────────────────────────── */

/**
 * Send an OTP code to a phone number (no Firestore user required).
 * Creates a minimal user object on the fly.
 */
export async function sendOtpNotification(
  userId: string,
  phone: string,
  code: string,
  minutes = 10,
): Promise<void> {
  const user: FullUser = { id: userId, phone };
  await notifyUser(user, ['whatsapp'], NotificationEvent.OTP_CODE, { code, minutes });
}

/**
 * Notify a vendor of a new incoming order (uses the vendor's registered phone).
 */
export async function notifyVendorNewOrder(
  vendorId: string,
  orderId: string,
  total: number,
  items: string,
  deliveryAddress: string,
  prepTime = '20 min',
): Promise<void> {
  try {
    const vendor = await fetchUserForNotification(vendorId);
    if (!vendor?.phone) return;
    await notifyUser(vendor, ['whatsapp', 'fcm'], NotificationEvent.VENDOR_NEW_ORDER, {
      orderId, total, items, deliveryAddress, prepTime,
    });
  } catch { /* non-fatal */ }
}

/**
 * Send a bus QR code / ticket details to a passenger via WhatsApp.
 */
export async function sendBusQrNotification(
  userId: string,
  phone: string,
  opts: {
    ref: string;
    route: string;
    departure: string;
    seat: string;
    passengerName: string;
    ticketUrl?: string;
  },
): Promise<void> {
  const user: FullUser = { id: userId, phone };
  await notifyUser(user, ['whatsapp'], NotificationEvent.BUS_QR_CODE, {
    ref:           opts.ref,
    route:         opts.route,
    departure:     opts.departure,
    seat:          opts.seat,
    passengerName: opts.passengerName,
    ticketUrl:     opts.ticketUrl ?? '',
  });
}

/**
 * Broadcast a promo code / campaign message to a list of phone numbers.
 * Each message is sent independently; failures are silently swallowed.
 */
export async function broadcastPromo(
  recipients: Array<{ id: string; phone: string }>,
  promoParams: {
    code?: string;
    message?: string;
    discount?: string | number;
    expiry?: string;
    minOrder?: string | number;
  },
): Promise<void> {
  await Promise.allSettled(
    recipients.map(r =>
      notifyUser({ id: r.id, phone: r.phone }, ['whatsapp'], NotificationEvent.PROMO_CODE, {
        code:     promoParams.code     ?? '',
        message:  promoParams.message  ?? '',
        discount: promoParams.discount ?? '',
        expiry:   promoParams.expiry   ?? '',
        minOrder: promoParams.minOrder ?? '',
      })
    )
  );
}
