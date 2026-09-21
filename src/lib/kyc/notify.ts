/**
 * EataLyft KYC — status-change notifier (Phase 4).
 *
 * Imported for side effect by the webhook route: maps internal transitions
 * to FCM pushes (no WhatsApp template exists for KYC — FCM only, so no
 * failed-template noise). Best-effort; never fails the webhook.
 */
import { fetchUserForNotification, NotificationEvent, notifyUser } from '@/lib/notifications';
import { setKycNotifier } from './service';
import type { KycInternalStatus } from './types';

function eventFor(to: KycInternalStatus): NotificationEvent | null {
  switch (to) {
    case 'VERIFIED':
      return NotificationEvent.KYC_VERIFIED;
    case 'REJECTED':
      return NotificationEvent.KYC_REJECTED;
    case 'IN_REVIEW':
    case 'PENDING':
      return NotificationEvent.KYC_IN_REVIEW;
    default:
      return null;
  }
}

setKycNotifier(async (uid: string, _from: KycInternalStatus, to: KycInternalStatus) => {
  const event = eventFor(to);
  if (!event) return;
  const user = await fetchUserForNotification(uid).catch(() => null);
  if (!user) return;
  await notifyUser(user, ['fcm'], event, { status: to }).catch(() => {});
  // Unified notify: inapp record + fan-out (provider sends above cover FCM).
  try {
    const { notifyEvent } = await import('@/lib/notify/service');
    await notifyEvent({ event: 'kyc.updated', entityId: uid, targets: [{ userId: uid }], params: { status: to }, channels: ['inapp'] });
  } catch { /* best-effort */ }
});
