/**
 * @fileOverview Web Push sender — VAPID + web-push (Phase 2, server-only).
 *
 * Keys: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT (mailto).
 * Unconfigured → every send reports `skipped` (never throws the fan-out).
 * 404/410 → token revoked. 429/5xx → 3 retries with backoff, then dead-letter.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import { NOTIFY_COLLECTIONS } from './types';
import { chunk, classifyWebpushStatus, sleep, tokenDocId } from './tokens';

export interface WebpushPayload {
  title: string;
  body: string;
  deepLink: string;
  event: string;
  entityId: string;
  unreadCount?: number;
  priority: string;
}

export interface WebpushResult {
  sent: number;
  revoked: number;
  dead: number;
  skipped: boolean;
}

interface StoredSubscription {
  userId: string;
  token: string; // JSON PushSubscription
  revoked?: boolean;
}

/**
 * Vault-first VAPID keys (admin Third-Party cards, audited writes) with env
 * fallback (getCredential covers both). Cached 60s inside the vault helper.
 */
async function vapidKeys(): Promise<{ subject: string; publicKey: string; privateKey: string } | null> {
  try {
    const { getCredential } = await import('@/lib/kyc/credentials');
    const env = process.env.NODE_ENV === 'production' ? 'production' : 'sandbox';
    const [publicKey, privateKey, subject] = await Promise.all([
      getCredential('webpush', env, 'public_key'),
      getCredential('webpush', env, 'private_key'),
      getCredential('webpush', env, 'subject'),
    ]);
    if (publicKey && privateKey) {
      return { subject: subject || 'mailto:support@eatalyft.cm', publicKey, privateKey };
    }
  } catch { /* fall through to direct env */ }
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:support@eatalyft.cm';
  if (!publicKey || !privateKey) return null;
  return { subject, publicKey, privateKey };
}

async function loadSubscriptions(userIds: string[]): Promise<StoredSubscription[]> {
  const db = getAdminFirestore();
  if (!db) return [];
  const out: StoredSubscription[] = [];
  for (const batch of chunk([...new Set(userIds)], 10)) {
    const snaps = await Promise.all(
      batch.map((uid) =>
        db!.collection(NOTIFY_COLLECTIONS.TOKENS)
          .where('userId', '==', uid)
          .where('kind', '==', 'webpush')
          .where('revoked', '==', false)
          .limit(10)
          .get()
          .catch(() => null),
      ),
    );
    for (const s of snaps) {
      s?.docs.forEach((d) => {
        const v = d.data() as Partial<StoredSubscription>;
        if (v.token) out.push({ userId: v.userId as string, token: v.token });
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

export async function sendWebpush(
  userIds: string[],
  payload: WebpushPayload,
): Promise<WebpushResult> {
  const empty: WebpushResult = { sent: 0, revoked: 0, dead: 0, skipped: true };
  const keys = await vapidKeys();
  if (!keys) return empty;
  const subs = await loadSubscriptions(userIds);
  if (subs.length === 0) return { ...empty, skipped: false };

  const webpush = await import('web-push').catch(() => null);
  if (!webpush) return { ...empty, skipped: false };
  webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    data: {
      event: payload.event,
      entityId: payload.entityId,
      deepLink: payload.deepLink,
      url: payload.deepLink, // SW click contract (legacy field)
      unreadCount: payload.unreadCount ?? 0,
      priority: payload.priority,
    },
    tag: `${payload.event}:${payload.entityId}`,
  });

  let sent = 0;
  let revoked = 0;
  let dead = 0;
  for (const sub of subs) {
    let subscription: { endpoint: string; keys: { p256dh: string; auth: string } };
    try {
      subscription = JSON.parse(sub.token) as typeof subscription;
      if (!subscription?.endpoint) throw new Error('bad-subscription');
    } catch {
      await revoke(sub.token);
      revoked += 1;
      continue;
    }
    let attempt = 0;
    let done = false;
    while (attempt < 3 && !done) {
      try {
        await webpush.sendNotification(subscription, body, { TTL: 3600, urgency: payload.priority === 'urgent' ? 'high' : 'normal' });
        sent += 1;
        done = true;
      } catch (err: unknown) {
        const status = (err as { statusCode?: number })?.statusCode ?? 0;
        const verdict = classifyWebpushStatus(status);
        if (verdict.action === 'revoke') {
          await revoke(sub.token);
          revoked += 1;
          done = true;
        } else if (verdict.action === 'retry' && attempt < 2) {
          attempt += 1;
          await sleep(1000 * 2 ** attempt);
        } else {
          dead += 1;
          await deadLetter({ channel: 'webpush', userId: sub.userId, event: payload.event, entityId: payload.entityId, error: `HTTP ${status}` });
          done = true;
        }
      }
    }
  }
  return { sent, revoked, dead, skipped: false };
}
