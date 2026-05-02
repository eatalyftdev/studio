/**
 * @fileOverview EataLyft Sync Engine — fault-tolerant offline action processor.
 *
 * Responsibilities:
 *  • Process the IndexedDB action queue sequentially (no flooding)
 *  • Exponential back-off: 2 s → 5 s → 10 s, max 3 retries
 *  • Mark items queued → syncing → success (removed) | failed
 *  • Trigger processing on network restoration (online event + SW Background Sync)
 *  • Include X-Client-Reference header for idempotency
 *  • Emit `offline-queue-update` CustomEvent so React hooks stay in sync
 */

import { getQueue, updateQueueItem, removeFromQueue, type OfflineAction } from './offline-queue';

const MAX_RETRIES  = 3;
const BACKOFF_MS   = [2_000, 5_000, 10_000] as const;
const EMIT_UPDATE  = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('offline-queue-update'));
  }
};

let _syncing = false;

async function getAuthToken(): Promise<string | null> {
  try {
    const { getApps, initializeApp }   = await import('firebase/app');
    const { getAuth }                  = await import('firebase/auth');
    const { firebaseConfig }           = await import('@/firebase/config');
    const apps = getApps();
    const app  = apps.length > 0 ? apps[0] : initializeApp(firebaseConfig);
    const auth = getAuth(app);
    await auth.authStateReady();
    return (await auth.currentUser?.getIdToken()) ?? null;
  } catch {
    return null;
  }
}

async function dispatch(action: OfflineAction): Promise<void> {
  const token = await getAuthToken();

  const headers: Record<string, string> = {
    'Content-Type':       'application/json',
    'X-Client-Reference': action.clientRef,
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(action.endpoint, {
    method:  'POST',
    headers,
    body:    JSON.stringify(action.payload),
    signal:  AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as Record<string, string>;
    throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
  }
}

/**
 * Process all queued/failed actions sequentially.
 * Safe to call multiple times — re-entrant guard ensures only one run at a time.
 */
export async function syncQueue(): Promise<void> {
  if (_syncing) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  _syncing = true;

  try {
    const all     = await getQueue();
    const pending = all
      .filter(a => a.status === 'queued' || a.status === 'failed')
      .sort((a, b) => a.createdAt - b.createdAt);

    for (const action of pending) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) break;

      await updateQueueItem(action.id, { status: 'syncing' });
      EMIT_UPDATE();

      try {
        await dispatch(action);
        await removeFromQueue(action.id);
      } catch {
        const retries = action.retries + 1;

        if (retries >= MAX_RETRIES) {
          await updateQueueItem(action.id, { status: 'failed', retries });
        } else {
          await updateQueueItem(action.id, { status: 'queued', retries });
          const delay = BACKOFF_MS[Math.min(retries - 1, BACKOFF_MS.length - 1)];
          await new Promise(r => setTimeout(r, delay));
        }
      }

      EMIT_UPDATE();
    }
  } finally {
    _syncing = false;
    EMIT_UPDATE();
  }
}

/**
 * Retry a specific failed action by id (reset retries to 0).
 */
export async function retryAction(id: string): Promise<void> {
  await updateQueueItem(id, { status: 'queued', retries: 0 });
  EMIT_UPDATE();
  syncQueue();
}

/**
 * Attach network event listeners and return a cleanup function.
 * Also wires up the ServiceWorker `SYNC_QUEUE` message so Background Sync
 * can trigger a client-side flush (which carries the auth token).
 */
export function initNetworkSync(): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleOnline = () => {
    EMIT_UPDATE();
    syncQueue();
    if ('serviceWorker' in navigator && 'SyncManager' in window) {
      navigator.serviceWorker.ready
        .then(reg => (reg as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } })
          .sync?.register('sync-bookings').catch(() => {}))
        .catch(() => {});
    }
  };

  const handleOffline = () => EMIT_UPDATE();

  const handleSwMessage = (event: MessageEvent) => {
    if (event.data?.type === 'SYNC_QUEUE') syncQueue();
    if (event.data?.type === 'SYNC_QUEUE_COMPLETE') EMIT_UPDATE();
  };

  window.addEventListener('online',  handleOnline);
  window.addEventListener('offline', handleOffline);
  navigator.serviceWorker?.addEventListener('message', handleSwMessage);

  if (navigator.onLine) syncQueue();

  return () => {
    window.removeEventListener('online',  handleOnline);
    window.removeEventListener('offline', handleOffline);
    navigator.serviceWorker?.removeEventListener('message', handleSwMessage);
  };
}
