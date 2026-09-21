/**
 * @fileOverview Expo Push Service sender + FCM-direct fallback (Phase 2, server-only).
 *
 * Primary: Expo Push Service (`EXPO_ACCESS_TOKEN`) — chunked tickets (≤100),
 * receipts checked, DeviceNotRegistered → revoke.
 * Fallback for kind=fcm tokens: firebase-admin FCM multicast (uses the same
 * service-account as the rest of the backend — no extra credential).
 * APNs stays Expo-managed (no direct APNs sender; see NOTIFICATIONS.md §4).
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import { NOTIFY_COLLECTIONS } from './types';
import { chunk, classifyExpoError, classifyFcmError, sleep, tokenDocId } from './tokens';

export interface PushPayload {
  title: string;
  body: string;
  deepLink: string;
  event: string;
  entityId: string;
  badge?: number;
  priority: string;
  channelId?: string; // Android channel (orders-urgent, orders, listings, …)
  sound?: string; // assigned library sound filename (Expo); web push ignores
}

export interface PushResult {
  sent: number;
  revoked: number;
  dead: number;
  skipped: boolean;
}

interface DeviceToken {
  userId: string;
  kind: string;
  platform: string;
  token: string;
}

const EXPO_SEND_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_RECEIPT_URL = 'https://exp.host/--/api/v2/push/getReceipts';

async function loadTokens(userIds: string[], kinds: string[]): Promise<DeviceToken[]> {
  const db = getAdminFirestore();
  if (!db) return [];
  const out: DeviceToken[] = [];
  for (const uid of [...new Set(userIds)]) {
    for (const kind of kinds) {
      const snap = await db
        .collection(NOTIFY_COLLECTIONS.TOKENS)
        .where('userId', '==', uid)
        .where('kind', '==', kind)
        .where('revoked', '==', false)
        .limit(10)
        .get()
        .catch(() => null);
      snap?.docs.forEach((d) => {
        const v = d.data() as Partial<DeviceToken>;
        if (v.token) out.push({ userId: v.userId as string, kind, platform: (v.platform as string) ?? 'unknown', token: v.token });
      });
    }
  }
  return out;
}

async function revoke(token: string): Promise<void> {
  const db = getAdminFirestore();
  if (!db) return;
  await db.collection(NOTIFY_COLLECTIONS.TOKENS).doc(tokenDocId(token)).update({ revoked: true }).catch(() => {});
}

async function deadLetter(entry: Record<string, unknown>): Promise<void> {
  const db = getAdminFirestore();
  if (!db) return;
  await db.collection(NOTIFY_COLLECTIONS.DEADLETTER).add({ ...entry, at: new Date().toISOString() }).catch(() => {});
}

/** Expo Push Service (kind=expo tokens). Vault-first token, env fallback. */
export async function sendExpoPush(userIds: string[], payload: PushPayload): Promise<PushResult> {
  const empty: PushResult = { sent: 0, revoked: 0, dead: 0, skipped: true };
  let accessToken: string | null = process.env.EXPO_ACCESS_TOKEN?.trim() || null;
  try {
    if (!accessToken) {
      const { getCredential } = await import('@/lib/kyc/credentials');
      accessToken = await getCredential('expo_push', process.env.NODE_ENV === 'production' ? 'production' : 'sandbox', 'access_token');
    }
  } catch { /* env fallback already tried */ }
  if (!accessToken) return empty;
  const tokens = await loadTokens(userIds, ['expo']);
  if (tokens.length === 0) return { ...empty, skipped: false };

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Accept-Encoding': 'gzip, deflate',
    Authorization: `Bearer ${accessToken}`,
  };

  let sent = 0;
  let revoked = 0;
  let dead = 0;
  const ticketIds: Array<{ id: string; token: string; userId: string }> = [];

  for (const batch of chunk(tokens, 100)) {
    const messages = batch.map((t) => ({
      to: t.token,
      title: payload.title,
      body: payload.body,
      data: { event: payload.event, entityId: payload.entityId, deepLink: payload.deepLink },
      badge: payload.badge,
      priority: payload.priority === 'urgent' ? 'high' : 'default',
      channelId: t.platform === 'android' ? (payload.channelId ?? 'default') : undefined,
      ...(payload.sound || payload.priority === 'urgent' ? { sound: payload.sound ?? 'default' } : {}),
      _displayInForeground: true,
    }));
    let attempt = 0;
    let ok = false;
    while (attempt < 3 && !ok) {
      try {
        const res = await fetch(EXPO_SEND_URL, { method: 'POST', headers, body: JSON.stringify(messages) });
        const json = (await res.json()) as { data?: Array<{ status: string; id?: string; message?: string; details?: { error?: string } }> };
        (json.data ?? []).forEach((ticket, i) => {
          const tok = batch[i];
          if (!tok) return;
          if (ticket.status === 'ok' && ticket.id) {
            ticketIds.push({ id: ticket.id, token: tok.token, userId: tok.userId });
            sent += 1;
          } else {
            const verdict = classifyExpoError(ticket.status, ticket.details?.error ?? ticket.message ?? '');
            if (verdict.action === 'revoke') {
              void revoke(tok.token);
              revoked += 1;
            } else {
              dead += 1;
              void deadLetter({ channel: 'expo', userId: tok.userId, event: payload.event, error: ticket.message ?? 'ticket-error' });
            }
          }
        });
        ok = true;
      } catch {
        attempt += 1;
        if (attempt < 3) await sleep(1000 * 2 ** attempt);
      }
    }
    if (!ok) {
      dead += batch.length;
      for (const tok of batch) {
        void deadLetter({ channel: 'expo', userId: tok.userId, event: payload.event, error: 'send-threw' });
      }
    }
  }

  // Receipts (async delivery failures, e.g. APNs rejections after accept).
  for (const batch of chunk(ticketIds, 100)) {
    try {
      const res = await fetch(EXPO_RECEIPT_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ids: batch.map((t) => t.id) }),
      });
      const json = (await res.json()) as { data?: Record<string, { status: string; message?: string; details?: { error?: string } }> };
      for (const t of batch) {
        const r = json.data?.[t.id];
        if (!r || r.status === 'ok') continue;
        const verdict = classifyExpoError(r.status, r.details?.error ?? r.message ?? '');
        if (verdict.action === 'revoke') {
          await revoke(t.token);
          revoked += 1;
          sent -= 1;
        }
      }
    } catch { /* receipts best-effort */ }
  }

  return { sent: Math.max(sent, 0), revoked, dead, skipped: false };
}

/** FCM-direct via firebase-admin (kind=fcm tokens, e.g. native data pushes). */
export async function sendFcmDirect(userIds: string[], payload: PushPayload): Promise<PushResult> {
  const empty: PushResult = { sent: 0, revoked: 0, dead: 0, skipped: true };
  const tokens = await loadTokens(userIds, ['fcm']);
  if (tokens.length === 0) return { ...empty, skipped: false };

  let adminApp: unknown = null;
  try {
    const { getAdminApp } = await import('@/lib/firebase-admin');
    adminApp = getAdminApp();
  } catch { /* noop */ }
  if (!adminApp) return { ...empty, skipped: false };

  const { getMessaging } = await import('firebase-admin/messaging').catch(() => ({ getMessaging: null as never }));
  if (!getMessaging) return { ...empty, skipped: false };

  let sent = 0;
  let revoked = 0;
  let dead = 0;
  for (const batch of chunk(tokens, 500)) {
    try {
      const resp = await getMessaging(adminApp as never).sendEachForMulticast({
        tokens: batch.map((t) => t.token),
        notification: { title: payload.title, body: payload.body },
        data: { event: payload.event, entityId: payload.entityId, deepLink: payload.deepLink },
        android: { priority: payload.priority === 'urgent' ? 'high' : 'normal', notification: { channelId: payload.channelId ?? 'default' } },
        apns: { payload: { aps: { badge: payload.badge, sound: 'default' } } },
      });
      sent += resp.successCount;
      for (let i = 0; i < batch.length; i++) {
        const r = resp.responses[i];
        if (r?.success) continue;
        const verdict = classifyFcmError((r?.error as { code?: string } | undefined)?.code ?? 'unknown');
        if (verdict.action === 'revoke') {
          await revoke(batch[i].token);
          revoked += 1;
        } else if (verdict.action === 'retry') {
          dead += 1;
          await deadLetter({ channel: 'fcm', userId: batch[i].userId, event: payload.event, error: verdict.reason });
        }
      }
    } catch {
      dead += batch.length;
    }
  }
  return { sent, revoked, dead, skipped: false };
}
