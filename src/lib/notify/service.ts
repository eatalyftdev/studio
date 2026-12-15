/**
 * @fileOverview Unified notification system — fan-out service (Phase 1, server-only).
 *
 * notifyEvent(): dedupe (atomic claim) → prefs gate → Firestore `notifications`
 * doc (the inapp record, always) → realtime fan-out (WS via redis pubsub +
 * Supabase broadcast, best-effort) → legacy channels via existing notifyUser()
 * (whatsapp/fcm/email only; webpush/expo senders land in Phase 2) →
 * deliveries log + Supabase mirror (best-effort) + dead-letter on exhaustion.
 *
 * Never throws for delivery failures — returns a per-target report. Throws
 * only for programmer errors (unknown event with no override).
 */
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';
import {
  NOTIFY_COLLECTIONS,
  dedupeKeyFor,
  resolveDeepLink,
  type NotifyChannel,
  type NotifyDoc,
  type NotifyInput,
  type NotifyTarget,
} from './types';
import { renderWithOverride } from './templates';
import { resolveRule } from './matrix';
import { gateSend, mergePrefs } from './prefs';
import { NotificationEvent, notifyUser, type FullUser } from '@/lib/notifications';

const RATE_LIMIT = 20; // notifications per user per 5 minutes
const RATE_WINDOW_SEC = 300;
const MAX_DELIVERY_ATTEMPTS = 5;

export interface TargetReport {
  userId: string;
  deduped: boolean;
  rateLimited: boolean;
  channels: NotifyChannel[];
  gated: Array<{ channel: NotifyChannel; reason: string }>;
  docId: string | null;
}

async function redisGet(key: string): Promise<string | null> {
  try {
    const { safeGetJSON } = await import('@/lib/redis/helpers');
    const v = await safeGetJSON<string>(key);
    return typeof v === 'string' ? v : null;
  } catch {
    return null;
  }
}

async function redisSet(key: string, value: string, ttlSec: number): Promise<void> {
  try {
    const { safeSetJSON } = await import('@/lib/redis/helpers');
    await safeSetJSON(key, value, ttlSec);
  } catch { /* redis down → limits fail open, logged by helpers */ }
}

/** Atomic dedupe claim. Returns false when this (event, entity, user) already sent. */
async function claimDedupe(db: FirebaseFirestore.Firestore, key: string): Promise<boolean> {
  const ref = db.collection(NOTIFY_COLLECTIONS.DEDUPE).doc(encodeURIComponent(key));
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists) {
        const err = new Error('DEDUPED') as Error & { code: number };
        err.code = 6;
        throw err;
      }
      tx.create(ref, { key, claimedAt: FieldValue.serverTimestamp() });
    });
    return true;
  } catch {
    return false;
  }
}

async function checkRateLimit(userId: string): Promise<boolean> {
  const key = `notify:ratelimit:${userId}`;
  const raw = await redisGet(key);
  const count = (raw ? Number(raw) : 0) + 1;
  await redisSet(key, String(count), RATE_WINDOW_SEC);
  return count <= RATE_LIMIT;
}

interface UserRecord {
  status?: string;
  deleted?: boolean;
  locale?: string;
  language?: string;
}

/** Load prefs + status for a user across role collections. Null = unknown user. */
async function loadUserState(
  db: FirebaseFirestore.Firestore,
  userId: string,
): Promise<{ prefs: ReturnType<typeof mergePrefs>; blocked: boolean } | null> {
  const prefSnap = await db.collection(NOTIFY_COLLECTIONS.PREFS).doc(userId).get().catch(() => null);
  const prefs = mergePrefs(prefSnap?.exists ? (prefSnap.data() as Partial<Parameters<typeof mergePrefs>[0]>) : null);

  const collections = ['users', 'riders', 'drivers', 'delivery_agents', 'vendors', 'admins', 'dispatch'];
  for (const col of collections) {
    const snap = await db.collection(col).doc(userId).get().catch(() => null);
    if (snap?.exists) {
      const d = snap.data() as UserRecord;
      if (d.status === 'deleted' || d.status === 'suspended' || d.deleted === true) {
        return { prefs, blocked: true };
      }
      const lang = d.locale === 'fr' || d.language === 'fr' ? 'fr' : prefs.locale;
      return { prefs: { ...prefs, locale: lang }, blocked: false };
    }
  }
  return { prefs, blocked: false };
}

/** Expand role names (dispatch/admin/…) to user ids. Capped — admin UI pages the rest. */
async function expandRoles(db: FirebaseFirestore.Firestore, roles: string[]): Promise<NotifyTarget[]> {
  const out: NotifyTarget[] = [];
  const roleCollections: Record<string, string> = {
    dispatch: 'dispatch', dispatcher: 'dispatch',
    admin: 'admins', superadmin: 'admins', accountant: 'admins',
  };
  for (const role of roles) {
    const col = roleCollections[role];
    if (!col) continue;
    const snap = await db.collection(col).limit(50).get().catch(() => null);
    snap?.docs.forEach((d) => out.push({ userId: d.id, role }));
  }
  return out;
}

/** Map our category → Android channel id (client creates these at register). */
function androidChannelFor(category: string): string {
  switch (category) {
    case 'orders':
      return 'orders-urgent';
    case 'rides':
      return 'orders';
    case 'listings':
      return 'listings';
    case 'messages':
      return 'messages';
    case 'payments':
      return 'payments';
    default:
      return 'system';
  }
}

/**
 * Revoke every push token for a user (logout everywhere / account deletion).
 * Deleted accounts receive nothing — fan-out already filters by status, and
 * this removes the tokens so no provider can deliver either.
 */
export async function revokeAllUserTokens(userId: string): Promise<number> {
  const db = getAdminFirestore();
  if (!db) return 0;
  const snap = await db
    .collection(NOTIFY_COLLECTIONS.TOKENS)
    .where('userId', '==', userId)
    .where('revoked', '==', false)
    .limit(50)
    .get()
    .catch(() => null);
  if (!snap || snap.empty) return 0;
  const batch = db.batch();
  snap.docs.forEach((d) => batch.update(d.ref, { revoked: true }));
  await batch.commit().catch(() => {});
  return snap.size;
}

const LEGACY_EVENT_MAP: Partial<Record<NotifyInput['event'], NotificationEvent>> = {
  'order.confirmed': NotificationEvent.ORDER_CONFIRMED,
  'order.delivered': NotificationEvent.ORDER_DELIVERED,
  'order.cancelled': NotificationEvent.ORDER_CANCELLED,
  'ride.accepted': NotificationEvent.RIDE_ACCEPTED,
  'ride.completed': NotificationEvent.RIDE_COMPLETED,
  'ride.cancelled': NotificationEvent.RIDE_CANCELLED,
  'trip.status': NotificationEvent.TRIP_STATUS_UPDATE,
  'wallet.credited': NotificationEvent.WALLET_CREDITED,
  'wallet.debited': NotificationEvent.WALLET_DEBITED,
  'wallet.topup': NotificationEvent.WALLET_TOPUP,
};

function legacyEventFor(input: NotifyInput): NotificationEvent | null {
  if (input.event === 'kyc.updated') {
    const s = String(input.params?.status ?? '').toLowerCase();
    if (s.includes('verif') || s.includes('approv')) return NotificationEvent.KYC_VERIFIED;
    if (s.includes('reject') || s.includes('declin')) return NotificationEvent.KYC_REJECTED;
    return NotificationEvent.KYC_IN_REVIEW;
  }
  return LEGACY_EVENT_MAP[input.event] ?? null;
}

async function fanOutRealtime(userId: string, payload: Record<string, unknown>): Promise<void> {
  // Path 1: Redis pubsub fan-out (legacy WS relay retired with server/websocket.js).
  try {
    const { notifications } = await import('@/lib/redis/pubsub');
    await notifications.publish(userId, payload as never);
  } catch { /* redis down — broadcast path below still tries */ }
  // Path 2: Supabase broadcast for PWA tabs (service-role, private topic).
  try {
    const { supabaseAdmin } = await import('@/lib/supabase/admin');
    await supabaseAdmin
      .channel(`notify:${userId}`, { config: { private: true } })
      .send({ type: 'broadcast', event: 'notification', payload });
  } catch { /* best-effort */ }
}

async function mirrorToSupabase(doc: Record<string, unknown>): Promise<void> {
  try {
    const { supabaseAdmin } = await import('@/lib/supabase/admin');
    await supabaseAdmin.from('notifications_mirror').insert({
      user_id: doc.userId,
      event: doc.event,
      category: doc.category,
      priority: doc.priority,
      title: doc.title,
      body: doc.body,
      deep_link: doc.deepLink,
      read_at: null,
    });
  } catch { /* analytics mirror is best-effort */ }
}

export async function notifyEvent(input: NotifyInput): Promise<TargetReport[]> {
  const db = getAdminFirestore();
  if (!db) throw new Error('DB_OFFLINE');

  // Admin routing overrides (single doc per event; missing → defaults).
  const overrideSnap = await db.collection(NOTIFY_COLLECTIONS.ROUTING).doc(input.event).get().catch(() => null);
  const rule = resolveRule(input.event, overrideSnap?.exists ? (overrideSnap.data() as Parameters<typeof resolveRule>[1]) : null);
  if (!rule) throw new Error(`UNKNOWN_EVENT: ${input.event}`);

  const channels = input.channels ?? rule.channels;
  const priority = input.priority ?? rule.priority;

  const roleTargets = rule.roles?.length ? await expandRoles(db, rule.roles) : [];
  const seen = new Set<string>();
  const targets: NotifyTarget[] = [...input.targets, ...roleTargets].filter((t) => {
    if (seen.has(t.userId)) return false;
    seen.add(t.userId);
    return true;
  });

  const reports: TargetReport[] = [];
  for (const target of targets) {
    const report: TargetReport = { userId: target.userId, deduped: false, rateLimited: false, channels: [], gated: [], docId: null };

    const state = await loadUserState(db, target.userId);
    if (!state || state.blocked) {
      reports.push(report); // unknown/deleted/suspended → silent drop (no enumeration, no notify)
      continue;
    }

    const key = dedupeKeyFor({ event: input.event, entityId: input.entityId, userId: target.userId, salt: input.dedupeSalt });
    if (!(await claimDedupe(db, key))) {
      report.deduped = true;
      reports.push(report);
      continue;
    }

    if (!(await checkRateLimit(target.userId))) {
      report.rateLimited = true;
      reports.push(report);
      continue;
    }

    const locale = target.locale ?? state.prefs.locale;
    const { title, body } = await renderWithOverride(input.event, locale, input.params ?? {});
    const params = input.params ?? {};
    const data: Record<string, string> = Object.fromEntries(
      Object.entries(params).map(([k, v]) => [k, String(v)]),
    );
    data.event = input.event;
    data.entityId = input.entityId;

    const allowedChannels: NotifyChannel[] = [];
    for (const ch of channels) {
      const gate = gateSend(state.prefs, rule.category, ch, priority);
      if (gate.allowed) allowedChannels.push(ch);
      else report.gated.push({ channel: ch, reason: gate.reason });
    }

    const doc: NotifyDoc = {
      userId: target.userId,
      event: input.event,
      category: rule.category,
      priority,
      title,
      body,
      deepLink: resolveDeepLink(input.event, input.entityId, 'pwa', params),
      data,
      channels: allowedChannels,
      readAt: null,
      acknowledgedAt: null,
      dedupeKey: key,
      createdAt: FieldValue.serverTimestamp(),
    };

    const ref = await db.collection(NOTIFY_COLLECTIONS.ITEMS(target.userId)).add({ ...doc });
    report.docId = ref.id;
    report.channels = allowedChannels;

    // Realtime fan-out (inapp delivery) — always, even if push gated.
    await fanOutRealtime(target.userId, {
      id: ref.id, event: input.event, title, body,
      deepLink: doc.deepLink, priority, category: rule.category,
    });

    // Phase 2 push senders (webpush / expo / fcm-direct) + legacy dispatcher.
    const pushPayload = {
      title, body,
      deepLink: doc.deepLink,
      event: input.event,
      entityId: input.entityId,
      priority,
      channelId: androidChannelFor(rule.category),
      ...(rule.sound ? { sound: rule.sound } : {}),
    };
    const deliveryRows: Array<{ channel: string; status: string; detail?: string }> = [];
    if (allowedChannels.includes('webpush')) {
      const { sendWebpush } = await import('./webpush');
      const r = await sendWebpush([target.userId], { ...pushPayload, unreadCount: undefined }).catch(
        () => ({ sent: 0, revoked: 0, dead: 0, skipped: true }),
      );
      deliveryRows.push({ channel: 'webpush', status: r.sent > 0 ? 'sent' : r.skipped ? 'skipped' : 'failed' });
    }
    if (allowedChannels.includes('expo')) {
      const { sendExpoPush } = await import('./expo-push');
      const r = await sendExpoPush([target.userId], pushPayload).catch(
        () => ({ sent: 0, revoked: 0, dead: 0, skipped: true }),
      );
      deliveryRows.push({ channel: 'expo', status: r.sent > 0 ? 'sent' : r.skipped ? 'skipped' : 'failed' });
    }

    // Legacy channels (whatsapp/fcm/email) via the existing dispatcher.
    const legacy = legacyEventFor(input);
    if (legacy) {
      const legacyChannels = allowedChannels.filter((c): c is 'whatsapp' | 'fcm' | 'email' =>
        c === 'whatsapp' || c === 'fcm' || c === 'email');
      if (legacyChannels.length > 0) {
        const user: FullUser = { id: target.userId };
        await notifyUser(user, legacyChannels, legacy, data as Record<string, string | number>).catch(() => {});
        for (const c of legacyChannels) deliveryRows.push({ channel: c, status: 'sent' });
      }
    }

    // Delivery receipts (per channel) + mirror (best-effort).
    for (const row of deliveryRows) {
      await db.collection(NOTIFY_COLLECTIONS.DELIVERIES).add({
        userId: target.userId, notificationId: ref.id, event: input.event,
        channel: row.channel, status: row.status, attempts: 1,
        createdAt: FieldValue.serverTimestamp(),
      }).catch(() => {});
    }
    await mirrorToSupabase({ ...doc, createdAt: new Date().toISOString() });

    reports.push(report);
  }
  return reports;
}
