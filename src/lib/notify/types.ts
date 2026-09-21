/**
 * @fileOverview Unified notification system — core types (Phase 1).
 *
 * Extends (never replaces) `NotificationEvent` in `@/lib/notifications`.
 * Firestore is authoritative; Supabase holds a best-effort mirror.
 */

export type NotifyChannel =
  | 'inapp'    // Firestore doc + realtime fan-out (always attempted first)
  | 'webpush'  // Web Push (VAPID) — PWA + desktop
  | 'expo'     // Expo Push Service / native FCM+APNs — mobile apps
  | 'fcm'      // legacy FCM web path (existing notifyUser)
  | 'whatsapp' // Meta Cloud API templates (existing notifyUser)
  | 'email'    // Mailgun (existing notifyUser)
  | 'sms';     // optional fallback (provider TBD — matrix only, no sender yet)

export type NotifyPriority = 'low' | 'normal' | 'high' | 'urgent';

export type NotifyCategory =
  | 'orders' | 'rides' | 'listings' | 'messages' | 'payments'
  | 'kyc' | 'system' | 'marketing';

/** Domain events. Legacy names match `NotificationEvent` values 1:1. */
export type NotifyEvent =
  // orders (food/parcel + generic order workflow)
  | 'order.placed' | 'order.confirmed' | 'order.assigned' | 'order.picked_up'
  | 'order.in_transit' | 'order.delivered' | 'order.cancelled'
  // rides / trips
  | 'ride.accepted' | 'ride.completed' | 'ride.cancelled' | 'trip.status'
  // listings / realtor
  | 'listing.submitted' | 'listing.approved' | 'listing.rejected'
  | 'listing.live' | 'listing.price_drop'
  | 'inquiry.created' | 'inquiry.replied'
  | 'viewing.requested' | 'viewing.accepted' | 'viewing.declined' | 'viewing.rescheduled'
  | 'booking.created' | 'booking.updated'
  // messaging / social
  | 'message.received' | 'review.created'
  // money
  | 'wallet.credited' | 'wallet.debited' | 'wallet.topup' | 'transfer.completed' | 'payout.created' | 'payout.completed'
  // identity
  | 'kyc.updated'
  // system
  | 'promo' | 'broadcast' | 'system.announcement';

export interface NotifyTarget {
  userId: string;
  role?: string;
  locale?: 'en' | 'fr';
}

export interface NotifyInput {
  event: NotifyEvent;
  /** Entity the event is about (order/listing/inquiry id). Feeds dedupe + deep links. */
  entityId: string;
  targets: NotifyTarget[];
  params?: Record<string, string | number | boolean>;
  /** Override matrix channels for this send (admin/test flows). */
  channels?: NotifyChannel[];
  /** Override matrix priority for this send. */
  priority?: NotifyPriority;
  /** Extra dedupe salt when the same (event, entity, user) may legitimately repeat. */
  dedupeSalt?: string;
}

export interface NotifyDoc {
  userId: string;
  event: NotifyEvent;
  category: NotifyCategory;
  priority: NotifyPriority;
  title: string;
  body: string;
  deepLink: string;
  data: Record<string, string>;
  channels: NotifyChannel[];
  readAt: string | null;
  acknowledgedAt: string | null;
  dedupeKey: string;
  createdAt: unknown; // serverTimestamp
}

export interface RoutingRule {
  channels: NotifyChannel[];
  priority: NotifyPriority;
  category: NotifyCategory;
  /** Roles that receive this event (in addition to explicit targets). */
  roles?: string[];
  /** Bypass quiet hours / DND (urgent dispatch only, explicit opt-in). */
  bypassQuietHours?: boolean;
  /** Assigned sound from the Sound Library (expo sound filename; also shown in dispatch UI). */
  sound?: string;
  /** Unacknowledged-urgent escalation delay (minutes). Used by order.placed. */
  escalateAfterMin?: number;
}

export type RoutingMatrix = Partial<Record<NotifyEvent, RoutingRule>>;

/** Firestore collection names for the notification store. */
export const NOTIFY_COLLECTIONS = {
  ITEMS: (uid: string) => `notifications/${uid}/items`,
  PREFS: 'notification_preferences',
  TOKENS: 'device_tokens',
  TEMPLATES: 'notification_templates',
  DELIVERIES: 'notification_deliveries',
  SOUNDS: 'notification_sounds',
  ROUTING: 'notification_routing',
  DEDUPE: 'notification_dedupe',
  DEADLETTER: 'notification_deadletter',
} as const;

/**
 * Resolve a deep link per platform. PWA paths are canonical; native uses the
 * `eatalyft://` scheme; web-push clicks carry the PWA path in `data.url`.
 */
export function resolveDeepLink(
  event: NotifyEvent,
  entityId: string,
  platform: 'pwa' | 'native',
  params?: Record<string, string | number | boolean>,
): string {
  const id = encodeURIComponent(entityId);
  const pwa = ((): string => {
    if (event.startsWith('order.')) return `/orders/${id}`;
    if (event === 'listing.submitted' || event === 'listing.approved' || event === 'listing.rejected') return `/realtor/listings/${id}`;
    if (event === 'listing.live' || event === 'listing.price_drop') return `/listings/${id}`;
    if (event.startsWith('inquiry.') || event.startsWith('viewing.')) return `/realtor/listings/${id}`;
    if (event.startsWith('booking.')) return `/hotel/bookings/${id}`;
    if (event === 'message.received') return `/chat/${String(params?.chatId ?? id)}`;
    if (event === 'review.created') return `/realty/${id}#reviews`;
    if (event.startsWith('wallet.') || event.startsWith('transfer.') || event.startsWith('payout.')) return `/user/wallet`;
    if (event === 'kyc.updated') return `/profile/verify`;
    if (event.startsWith('ride.')) return `/ride/${id}`;
    if (event === 'trip.status') return `/track/${id}`;
    if (event === 'promo' || event === 'broadcast' || event === 'system.announcement') return `/notifications`;
    return `/notifications`;
  })();
  if (platform === 'native') {
    return `eatalyft://${pwa.replace(/^\//, '')}`;
  }
  return pwa;
}

export function dedupeKeyFor(input: Pick<NotifyInput, 'event' | 'entityId'> & { userId: string; salt?: string }): string {
  return ['notify', input.event, input.entityId, input.userId, input.salt ?? 'v1'].join(':');
}
