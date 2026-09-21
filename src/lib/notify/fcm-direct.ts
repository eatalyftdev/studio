/**
 * @fileOverview FCM-direct sender via firebase-admin (Phase 2, server-only).
 *
 * Covers kind=fcm device tokens (native data path + fallback when Expo Push
 * is unconfigured). Reuses existing Firebase Admin credentials — no new keys.
 * Invalid registrations are pruned; counts feed the delivery receipt.
 */
import { NOTIFY_COLLECTIONS } from './types';

export interface FcmDirectResult {
  ok: string[];
  pruned: string[];
  failed: string[];
  unconfigured: boolean;
}

export async function sendFcmDirect(
  targets: Array<{ docId: string; token: string }>,
  content: { title: string; body: string; data: Record<string, string> },
): Promise<FcmDirectResult> {
  const result: FcmDirectResult = { ok: [], pruned: [], failed: [], unconfigured: false };
  if (targets.length === 0) return result;
  try {
    const { getAdminApp } = await import('@/lib/firebase-admin');
    const app = getAdminApp();
    if (!app) {
      result.unconfigured = true;
      return result;
    }
    const { getMessaging } = await import('firebase-admin/messaging');
    const messaging = getMessaging(app);
    const { getAdminFirestore } = await import('@/lib/firebase-admin');
    const db = getAdminFirestore();

    for (const t of targets) {
      try {
        await messaging.send({
          token: t.token,
          notification: { title: content.title, body: content.body },
          data: content.data,
          android: { priority: 'high' },
          apns: { payload: { aps: { sound: 'default' } } },
        });
        result.ok.push(t.docId);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code ?? '';
        if (code.includes('registration-token-not-registered') || code.includes('invalid-argument')) {
          await db?.collection(NOTIFY_COLLECTIONS.TOKENS).doc(t.docId).update({ revoked: true }).catch(() => {});
          result.pruned.push(t.docId);
        } else {
          result.failed.push(t.docId);
        }
      }
    }
  } catch {
    result.unconfigured = true;
  }
  return result;
}
