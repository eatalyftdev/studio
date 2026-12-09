/* cache-bust: 20261209235915 */
/**
 * @fileOverview Universal EataSync Service Worker v7.
 *
 * v7 changes vs v6:
 *  - flushPendingLocations: reads from IndexedDB `eatalyft-location-queue`
 *    (not Cache API), uses correct endpoint /api/location/update, reads auth
 *    token from IndexedDB `eatalyft-auth`.
 *  - Added `periodicsync` event handler for Chrome Android background location.
 *  - Background location queue stored in IndexedDB for reliability.
 *  - GPS-active notification management (show/clear from SW context).
 */

const CACHE_NAME = 'eatalyft-hub-v7';
const ASSETS_TO_CACHE = [
  '/favicon.png',
  '/car-icon.svg',
  '/bike-icon.svg',
  '/notification.mp3',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

// ─── Install ──────────────────────────────────────────────────────────────────

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE.map(url => new Request(url, { cache: 'reload' })));
    }).catch(() => { /* non-fatal */ })
  );
  // No self.skipWaiting() — wait for all tabs to close before activating.
});

// ─── Activate ─────────────────────────────────────────────────────────────────

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) return caches.delete(name);
        })
      )
    ).then(() => self.clients.claim())
  );
});

// ─── Messages ─────────────────────────────────────────────────────────────────

self.addEventListener('message', async (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data === 'CLEAR_CACHE') {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames.map((name) => caches.delete(name)));
    event.source?.postMessage({ type: 'CACHE_CLEARED' });
  }
});

// ─── Fetch ────────────────────────────────────────────────────────────────────

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (event.request.method !== 'GET') return;
  if (url.origin !== self.location.origin && !url.hostname.includes('googleapis')) return;

  // Next.js chunks: always network-first, never cache.
  if (url.pathname.startsWith('/_next/')) {
    event.respondWith(
      fetch(event.request).catch(() => new Response('', { status: 503 }))
    );
    return;
  }

  // API routes: always network-first.
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request).catch(() => new Response('', { status: 503 }))
    );
    return;
  }

  // Navigation: always network-first with minimal offline fallback.
  if (event.request.mode === 'navigate' || event.request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(event.request).catch(() =>
        new Response(
          '<html><body style="font-family:sans-serif;text-align:center;padding:4rem"><h2>You are offline</h2><p>Please check your connection and try again.</p></body></html>',
          { status: 503, headers: { 'Content-Type': 'text/html' } }
        )
      )
    );
    return;
  }

  // Static assets: cache-first.
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      });
    }).catch(() => new Response('', { status: 503 }))
  );
});

// ─── Background Sync ──────────────────────────────────────────────────────────

self.addEventListener('sync', (event) => {
  if (event.tag === 'location-sync') {
    event.waitUntil(flushPendingLocations());
  }
  if (event.tag === 'sync-bookings') {
    event.waitUntil(flushPendingBookings());
  }
});

// ─── Periodic Sync (Chrome Android installed PWA) ─────────────────────────────
// Fires every ~15 s while the device has network, even when the tab is not active.

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'location-sync') {
    event.waitUntil(flushPendingLocations());
  }
});

// ─── IndexedDB helpers (SW context) ──────────────────────────────────────────

function idbOpen(name, version, stores) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      for (const store of stores) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { autoIncrement: true });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

function idbGetAll(db, storeName) {
  return new Promise((resolve) => {
    const tx  = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror   = () => resolve([]);
  });
}

function idbGetAllKeys(db, storeName) {
  return new Promise((resolve) => {
    const tx  = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAllKeys();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror   = () => resolve([]);
  });
}

function idbDelete(db, storeName, key) {
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = resolve;
    tx.onerror    = resolve;
  });
}

function idbGet(db, storeName, key) {
  return new Promise((resolve) => {
    const tx  = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => resolve(null);
  });
}

// ─── Location Flush ───────────────────────────────────────────────────────────

/**
 * Read queued locations from IndexedDB and POST them to /api/location/update.
 * Auth token is read from IndexedDB `eatalyft-auth` (persisted by the hook).
 * Only processes up to 20 items per flush to avoid blocking the SW.
 */
async function flushPendingLocations() {
  try {
    // Read auth credentials
    const authDb    = await idbOpen('eatalyft-auth', 1, ['tokens']);
    const authEntry = await idbGet(authDb, 'tokens', 'current');
    authDb.close();

    if (!authEntry || !authEntry.token) return; // No token — can't authenticate

    const { token } = authEntry;

    // Read queued locations
    const locDb  = await idbOpen('eatalyft-location-queue', 1, ['locations']);
    const items  = await idbGetAll(locDb, 'locations');
    const keys   = await idbGetAllKeys(locDb, 'locations');

    // Process newest-first and cap at 20 to keep SW alive
    const toProcess = items.slice(-20);
    const toKeys    = keys.slice(-20);

    for (let i = 0; i < toProcess.length; i++) {
      const item = toProcess[i];
      const key  = toKeys[i];

      try {
        const res = await fetch('/api/location/update', {
          method:  'POST',
          headers: {
            'Content-Type':  'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({
            latitude:  item.latitude,
            longitude: item.longitude,
            heading:   item.heading  ?? null,
            speed:     item.speed    != null ? item.speed * 3.6 : null,
            isOnline:  true,
          }),
        });

        if (res.ok || res.status === 401 || res.status === 403) {
          // Success or auth error (can't fix here) — remove from queue
          await idbDelete(locDb, 'locations', key);
        }
        // On 5xx / network error: leave in queue for next sync
      } catch {
        // Network error — leave for retry
      }
    }

    locDb.close();

    // Notify open clients that the sync completed
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(c => c.postMessage({ type: 'LOCATION_SYNC_COMPLETE' }));
  } catch (err) {
    console.warn('[SW] flushPendingLocations failed:', err);
  }
}

// ─── Booking Flush ────────────────────────────────────────────────────────────

async function flushPendingBookings() {
  try {
    const db = await idbOpen('eatalyft-offline-queue', 1, ['actions']);

    const items = await idbGetAll(db, 'actions');
    const keys  = await idbGetAllKeys(db, 'actions');

    const pending = items
      .map((a, i) => ({ ...a, _key: keys[i] }))
      .filter(a => a.status === 'queued' || a.status === 'failed')
      .sort((a, b) => a.createdAt - b.createdAt);

    for (const action of pending) {
      try {
        const res = await fetch(action.endpoint, {
          method:  'POST',
          headers: {
            'Content-Type':       'application/json',
            'X-Client-Reference': action.clientRef || '',
          },
          body: JSON.stringify(action.payload),
        });

        if (res.ok) {
          await idbDelete(db, 'actions', action._key);
        } else if (res.status !== 401 && res.status !== 403) {
          // Retry with backoff counter (max 3 retries then mark failed)
          const tx = db.transaction('actions', 'readwrite');
          tx.objectStore('actions').put({
            ...action,
            status:  (action.retries || 0) >= 2 ? 'failed' : 'queued',
            retries: (action.retries || 0) + 1,
          }, action._key);
        }
      } catch { /* leave as queued */ }
    }

    db.close();

    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(c => c.postMessage({ type: 'SYNC_QUEUE_COMPLETE' }));
    clients.forEach(c => c.postMessage({ type: 'SYNC_QUEUE' }));
  } catch { /* non-fatal */ }
}

// ─── Push Notifications ───────────────────────────────────────────────────────

self.addEventListener('push', (event) => {
  if (!event.data) return;

  const show = async () => {
    let title   = 'EataLyft';
    let options = {
      body:               'You have a new update.',
      icon:               '/icons/icon-192x192.png',
      badge:              '/icons/icon-192x192.png',
      tag:                'eatalyft-notification',
      data:               {},
      requireInteraction: false,
      vibrate:            [120, 60, 120],
      actions:            [],
    };

    try {
      const data     = event.data.json();
      title          = data.notification?.title || data.title || title;
      const body     = data.notification?.body  || data.body  || options.body;
      const notifData = data.data || {};
      const notifType = notifData.type || notifData.event || '';
      try {
        const count = Number(notifData.unreadCount || 0);
        if (typeof self.navigator !== 'undefined' && self.navigator.setAppBadge && count > 0) self.navigator.setAppBadge(count);
      } catch { /* badging best-effort */ }

      let actions = [];
      if (notifType.includes('ride_request') || notifType.includes('delivery_request') || notifType.includes('job')) {
        actions = [
          { action: 'accept',  title: '✅ Accept'  },
          { action: 'decline', title: '❌ Decline' },
        ];
      } else if (notifType.includes('ride') || notifType.includes('order') || notifType.includes('parcel')) {
        actions = [{ action: 'view', title: '👁 View' }];
      } else if (notifType.includes('chat')) {
        actions = [{ action: 'reply', title: '💬 Open Chat' }];
      }

      options = {
        body, icon: '/icons/icon-192x192.png', badge: '/icons/icon-192x192.png',
        tag:  data.tag || `eatalyft-${notifType || Date.now()}`,
        data: notifData,
        requireInteraction: notifType.includes('request') || notifType.includes('job'),
        vibrate: [120, 60, 120],
        actions,
      };
    } catch {
      try { options.body = event.data.text(); } catch { /* silent */ }
    }

    await self.registration.showNotification(title, options);
  };

  event.waitUntil(show());
});

// ─── Notification Click ───────────────────────────────────────────────────────

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const notifData = event.notification.data || {};
  const action    = event.action;

  // Don't navigate if the user dismissed the persistent GPS notification
  if (event.notification.tag === 'gps-active') return;

  // Unified notify contract (Phase 2): prefer data.deepLink.
  let url = notifData.deepLink || notifData.url || '/dashboard';
  if (action === 'accept'  && notifData.rideId)  url = `/driver/dashboard`;
  if (action === 'accept'  && notifData.jobId)   url = `/handyman/dashboard`;
  if (action === 'reply'   && notifData.chatId)  url = `/chat/${notifData.chatId}`;
  if (action === 'view'    && notifData.rideId)  url = `/ride/${notifData.rideId}`;
  if (action === 'view'    && notifData.orderId) url = `/orders/${notifData.orderId}`;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.focus();
          if ('navigate' in client) client.navigate(url);
          return;
        }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});

self.addEventListener('notificationclose', () => {
  // Future: log dismissed notifications for engagement analytics
});
