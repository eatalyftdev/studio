/**
 * @fileOverview EataLyft Horizon — Unified Notification Dispatcher
 *
 * notifyUser() is the single entry point for all user-facing notifications.
 * It fans out to WhatsApp (WAHA), FCM push, and email simultaneously,
 * logs each attempt to Firestore `notification_logs`, and never throws —
 * channel failures are isolated from each other.
 *
 * @example
 *   await notifyUser(user, ['whatsapp', 'fcm', 'email'], NotificationEvent.ORDER_CONFIRMED, { orderId, total, eta });
 */

import { sendNotificationWhatsApp, WahaTemplate, type WahaUser } from '@/lib/waha';
import { logger } from '@/lib/server-logger';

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
  DRIVER_JOB_ALERT     = 'DRIVER_JOB_ALERT',
  TRIP_STATUS_UPDATE   = 'TRIP_STATUS_UPDATE',
  WALLET_CREDITED      = 'WALLET_CREDITED',
  WALLET_DEBITED       = 'WALLET_DEBITED',
  OTP_CODE             = 'OTP_CODE',
  PROMO_CODE           = 'PROMO_CODE',
}

export type NotificationChannel = 'whatsapp' | 'fcm' | 'email';

/* ── Event → Template mapping ───────────────────────────────────────────────── */

const EVENT_TO_TEMPLATE: Partial<Record<NotificationEvent, WahaTemplate>> = {
  [NotificationEvent.ORDER_CONFIRMED]:      'orderConfirmed',
  [NotificationEvent.ORDER_DELIVERED]:      'orderDelivered',
  [NotificationEvent.ORDER_CANCELLED]:      'orderCancelled',
  [NotificationEvent.RIDE_ACCEPTED]:        'rideAccepted',
  [NotificationEvent.RIDE_COMPLETED]:       'rideCompleted',
  [NotificationEvent.RIDE_CANCELLED]:       'rideCancelled',
  [NotificationEvent.BUS_TICKET_BOOKED]:    'busTicketBooked',
  [NotificationEvent.BUS_TICKET_CANCELLED]: 'busTicketCancelled',
  [NotificationEvent.DRIVER_JOB_ALERT]:     'driverJobAlert',
  [NotificationEvent.TRIP_STATUS_UPDATE]:   'tripStatusUpdate',
  [NotificationEvent.WALLET_CREDITED]:      'walletCredited',
  [NotificationEvent.WALLET_DEBITED]:       'walletDebited',
  [NotificationEvent.OTP_CODE]:             'otpCode',
};

/* ── FCM title/body per event ───────────────────────────────────────────────── */

type FcmContent = { title: string; body: string };

function buildFcmContent(event: NotificationEvent, params: Record<string, string | number>): FcmContent {
  switch (event) {
    case NotificationEvent.ORDER_CONFIRMED:
      return { title: '✅ Commande Confirmée', body: `Commande #${params.orderId || ''} — ${params.total || 0} FCFA` };
    case NotificationEvent.ORDER_DELIVERED:
      return { title: '🎉 Livraison Effectuée', body: `Commande #${params.orderId || ''} livrée avec succès!` };
    case NotificationEvent.ORDER_CANCELLED:
      return { title: '❌ Commande Annulée', body: `Commande #${params.orderId || ''} annulée.` };
    case NotificationEvent.RIDE_ACCEPTED:
      return { title: '🚕 Pilote Assigné', body: `${params.driverName || 'Votre pilote'} arrive (${params.eta || ''})` };
    case NotificationEvent.RIDE_COMPLETED:
      return { title: '✅ Course Terminée', body: `Montant: ${params.amount || 0} FCFA` };
    case NotificationEvent.RIDE_CANCELLED:
      return { title: '❌ Course Annulée', body: `Raison: ${params.reason || 'Non spécifiée'}` };
    case NotificationEvent.BUS_TICKET_BOOKED:
      return { title: '🚌 Billet Confirmé', body: `${params.route || ''} · Siège ${params.seat || ''}` };
    case NotificationEvent.BUS_TICKET_CANCELLED:
      return { title: '❌ Billet Annulé', body: `Réf: ${params.ref || ''}` };
    case NotificationEvent.DRIVER_JOB_ALERT:
      return { title: '📦 Nouvelle Mission', body: `${params.pickupAddress || ''} — ${params.reward || 0} FCFA` };
    case NotificationEvent.TRIP_STATUS_UPDATE:
      return { title: '🚌 Statut du Voyage', body: `${params.status || ''}: ${params.detail || ''}` };
    case NotificationEvent.WALLET_CREDITED:
      return { title: '💰 EataPay Crédité', body: `+${params.amount || 0} FCFA · Solde: ${params.newBalance || 0} FCFA` };
    case NotificationEvent.WALLET_DEBITED:
      return { title: '💸 Débit EataPay', body: `-${params.amount || 0} FCFA · Solde: ${params.newBalance || 0} FCFA` };
    case NotificationEvent.OTP_CODE:
      return { title: '🔐 Code de Vérification', body: `Votre OTP: ${params.code || ''}` };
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

async function writeLog(entry: LogEntry): Promise<string | null> {
  try {
    const { getDb } = await import('@/ai/firebase');
    const { Timestamp } = await import('firebase-admin/firestore');
    const db = getDb();
    if (!db) return null;
    const ref = db.collection('notification_logs').doc();
    await ref.set({ ...entry, createdAt: Timestamp.now() });
    return ref.id;
  } catch (err) {
    logger.warn('[Notifications] Failed to write log', { extra: { error: (err as Error).message } });
    return null;
  }
}

/* ── Channel Dispatchers ────────────────────────────────────────────────────── */

async function dispatchWhatsApp(
  user: WahaUser,
  event: NotificationEvent,
  params: Record<string, string | number>
): Promise<void> {
  const template = EVENT_TO_TEMPLATE[event];
  if (!template) {
    await writeLog({ userId: user.id, event, channel: 'whatsapp', status: 'failed', provider: 'waha', error: 'No template for event', params, createdAt: null as any });
    return;
  }

  const result = await sendNotificationWhatsApp(user, template, params);

  await writeLog({
    userId: user.id,
    event,
    channel: 'whatsapp',
    status: result.success ? 'sent' : 'failed',
    provider: 'waha',
    messageId: result.messageId,
    error: result.error,
    params,
    createdAt: null as any,
  });
}

async function dispatchFcm(
  user: WahaUser & { fcmTokens?: string[] },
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
      userId: user.id,
      event,
      channel: 'fcm',
      status: result.success ? 'sent' : 'failed',
      provider: 'fcm',
      error: result.success ? undefined : (result.error ?? 'FCM_FAILED'),
      params,
      createdAt: null as any,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    await writeLog({ userId: user.id, event, channel: 'fcm', status: 'failed', provider: 'fcm', error: msg, params, createdAt: null as any });
  }
}

async function dispatchEmail(
  user: WahaUser & { email?: string },
  event: NotificationEvent,
  params: Record<string, string | number>
): Promise<void> {
  const { title, body } = buildFcmContent(event, params);

  if (!user.email) {
    await writeLog({ userId: user.id, event, channel: 'email', status: 'failed', provider: 'mailgun', error: 'NO_EMAIL', params, createdAt: null as any });
    return;
  }

  try {
    const { sendEmail } = await import('@/lib/mail/mailgun');
    await sendEmail({
      to: user.email,
      subject: title,
      html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px">
        <h2 style="color:#e11d48">${title}</h2>
        <p style="color:#374151;line-height:1.6">${body.replace(/\n/g, '<br/>')}</p>
        <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"/>
        <p style="color:#9ca3af;font-size:12px">EataLyft Technologies Ltd · Cameroun</p>
      </div>`,
      templateName: event.toLowerCase(),
      metadata: { userId: user.id, event },
    });

    await writeLog({ userId: user.id, event, channel: 'email', status: 'sent', provider: 'mailgun', params, createdAt: null as any });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    await writeLog({ userId: user.id, event, channel: 'email', status: 'failed', provider: 'mailgun', error: msg, params, createdAt: null as any });
  }
}

/* ── Main Dispatcher ────────────────────────────────────────────────────────── */

export type FullUser = WahaUser & { email?: string; fcmTokens?: string[] };

/**
 * Dispatches a notification to a user over one or more channels.
 * Each channel fires independently — one failure does NOT block others.
 *
 * @param user     - User object: must have { id }; phone/email/fcmTokens are optional
 * @param channels - Array of channels to use
 * @param event    - Typed notification event
 * @param params   - Template/push parameters
 * @returns Promise that resolves when all channels have settled
 * @throws Never — all errors are logged internally
 * @security userId comes from verified Firebase token — never from request body
 */
export async function notifyUser(
  user: FullUser,
  channels: NotificationChannel[],
  event: NotificationEvent,
  params: Record<string, string | number>
): Promise<void> {
  const dispatchers: Promise<void>[] = [];

  for (const ch of channels) {
    switch (ch) {
      case 'whatsapp':
        if (user.phone) {
          dispatchers.push(dispatchWhatsApp(user, event, params).catch((e: Error) => {
            logger.warn('[Notifications] WhatsApp dispatch error', { extra: { error: e.message, userId: user.id, event } });
          }));
        }
        break;
      case 'fcm':
        dispatchers.push(dispatchFcm(user, event, params).catch((e: Error) => {
          logger.warn('[Notifications] FCM dispatch error', { extra: { error: e.message, userId: user.id, event } });
        }));
        break;
      case 'email':
        dispatchers.push(dispatchEmail(user, event, params).catch((e: Error) => {
          logger.warn('[Notifications] Email dispatch error', { extra: { error: e.message, userId: user.id, event } });
        }));
        break;
    }
  }

  await Promise.allSettled(dispatchers);
}

/* ── User Fetcher Helper ─────────────────────────────────────────────────────── */

/**
 * Fetches a minimal user object from Firestore needed by notifyUser().
 *
 * @param userId - Firebase UID
 * @returns FullUser or null if not found
 */
export async function fetchUserForNotification(userId: string): Promise<FullUser | null> {
  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return null;

    const snap = await db.collection('users').doc(userId).get();
    if (!snap.exists) return null;

    const data = snap.data()!;
    const fcmTokens: string[] = [];
    if (data.fcmToken) fcmTokens.push(data.fcmToken);
    if (Array.isArray(data.fcmTokens)) {
      data.fcmTokens.forEach((t: string) => { if (t) fcmTokens.push(t); });
    }

    return {
      id: userId,
      phone: data.phone || data.phoneNumber || undefined,
      email: data.email || undefined,
      fcmTokens: [...new Set(fcmTokens)],
    };
  } catch {
    return null;
  }
}
