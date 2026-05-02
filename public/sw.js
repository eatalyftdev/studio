/**
 * @fileOverview Universal EataSync Service Worker v6.
 * Network-first for navigation and API, cache-first for static assets.
 * Supports push notifications (with vibration + action buttons),
 * background sync, and update flow.
 *
 * v6 changes:
 *  - Removed auto-skipWaiting from install (prevents mid-form page takeovers).
 *    New SW waits until all tabs are closed before activating.
 *    skipWaiting is still available on demand via postMessage('SKIP_WAITING').
 *  - Removed the dangerous offline fallback that served cached '/' for
 *    failed navigation requests (was redirecting users away from /login).
 *  - Next.js _next/static/ chunks are NOT cached (content-hashed in prod,
 *    changes break things in dev). All other static assets remain cached.
 */

const CACHE_NAME = 'eatalyft-hub-v6';
const ASSETS_TO_CACHE = [
  '/favicon.png',
  '/car-icon.svg',
  '/bike-icon.svg',
  '/notification.mp3',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

// Install: pre-cache critical static assets only.
// NO skipWaiting here — the new SW waits until old SW is no longer needed.
// This prevents the new SW from claiming mid-form sessions and causing reloads.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE.map(url => new Request(url, { cache: 'reload' })));
    }).catch(() => {
      // Non-fatal: some assets may not exist yet
    })
  );
  // No self.skipWaiting() — wait for all tabs to close before activating.
});

// Activate: purge all old caches and claim clients.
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

// Message: handle skipWaiting (triggered by the app after user confirms update),
// cache clear, and background location sync.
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

// Fetch: routing strategy per request type.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Only handle GET — let POST/DELETE/etc pass through untouched.
  if (event.request.method !== 'GET') return;

  // Only handle same-origin requests (+ googleapis for reCAPTCHA scripts).
  if (url.origin !== self.location.origin && !url.hostname.includes('googleapis')) return;

  // Next.js internal chunks: always network-first, never cache.
  // In dev mode these URLs reuse the same path for updated code;
  // caching them would serve stale JS after every code change.
  if (url.pathname.startsWith('/_next/')) {
    event.respondWith(
      fetch(event.request).catch(() => new Response('', { status: 503 }))
    );
    return;
  }

  // API routes: always network-first, never cache.
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request).catch(() => new Response('', { status: 503 }))
    );
    return;
  }

  // Navigation (HTML pages): always network-first.
  // On failure we return a minimal offline response — NOT the cached '/'
  // (which would redirect users away from /login, /signup, etc.).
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

  // Static assets (images, fonts, audio, manifests): cache-first.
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

// Background Sync — bookings queue + location updates
self.addEventListener('sync', (event) => {
  if (event.tag === 'location-sync') {
    event.waitUntil(flushPendingLocations());
  }
  if (event.tag === 'sync-bookings') {
    event.waitUntil(flushPendingBookings());
  }
});

/**
 * Flush the IndexedDB offline-booking queue from the Service Worker context.
 * Processes queued/failed actions sequentially. Auth tokens are not available
 * in the SW, so requests without auth will 401 gracefully; the client-side
 * syncQueue (triggered via postMessage) handles authenticated retries.
 * The SW pass is a best-effort attempt for non-auth-gated idempotent routes.
 */
async function flushPendingBookings() {
  try {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('eatalyft-offline-queue', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror  = () => reject(req.error);
      req.onupgradeneeded = (e) => {
        const d = e.target.result;
        if (!d.objectStoreNames.contains('actions')) {
          d.createObjectStore('actions', { keyPath: 'id' });
        }
      };
    });

    const items = await new Promise((resolve) => {
      const tx  = db.transaction('actions', 'readonly');
      const req = tx.objectStore('actions').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror   = () => resolve([]);
    });

    const pending = items
      .filter(a => a.status === 'queued' || a.status === 'failed')
      .sort((a, b) => a.createdAt - b.createdAt);

    for (const action of pending) {
      try {
        const res = await fetch(action.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type':       'application/json',
            'X-Client-Reference': action.clientRef || '',
          },
          body: JSON.stringify(action.payload),
        });

        if (res.ok) {
          await new Promise((resolve) => {
            const tx = db.transaction('actions', 'readwrite');
            tx.objectStore('actions').delete(action.id);
            tx.oncomplete = resolve;
            tx.onerror    = resolve;
          });
        } else if (res.status !== 401 && res.status !== 403) {
          const retries = (action.retries || 0) + 1;
          await new Promise((resolve) => {
            const tx = db.transaction('actions', 'readwrite');
            tx.objectStore('actions').put({
              ...action,
              status:  retries >= 3 ? 'failed' : 'queued',
              retries,
            });
            tx.oncomplete = resolve;
            tx.onerror    = resolve;
          });
        }
      } catch {
        // Network error — leave as queued for client retry
      }
    }

    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(c => c.postMessage({ type: 'SYNC_QUEUE_COMPLETE' }));
    clients.forEach(c => c.postMessage({ type: 'SYNC_QUEUE' }));
  } catch {
    // Non-fatal: SW IndexedDB access failed
  }
}

async function flushPendingLocations() {
  try {
    const cache = await caches.open('eatalyft-location-queue');
    const keys = await cache.keys();
    for (const req of keys) {
      const resp = await cache.match(req);
      const body = await resp.json();
      try {
        await fetch('/api/driver/location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        await cache.delete(req);
      } catch {
        // Will retry on next sync
      }
    }
  } catch {
    // Non-fatal
  }
}

// Push Notifications — with vibration pattern and action buttons
self.addEventListener('push', (event) => {
  if (!event.data) return;

  const show = async () => {
    let title = 'EataLyft';
    let options = {
      body: 'You have a new update.',
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-192x192.png',
      tag: 'eatalyft-notification',
      data: {},
      requireInteraction: false,
      vibrate: [120, 60, 120],
      actions: [],
    };

    try {
      const data = event.data.json();
      title = data.notification?.title || data.title || title;
      const body = data.notification?.body || data.body || options.body;
      const notifData = data.data || {};
      const notifType = notifData.type || '';

      let actions = [];
      if (notifType.includes('ride_request') || notifType.includes('delivery_request') || notifType.includes('job')) {
        actions = [
          { action: 'accept', title: '✅ Accept' },
          { action: 'decline', title: '❌ Decline' },
        ];
      } else if (notifType.includes('ride') || notifType.includes('order') || notifType.includes('parcel')) {
        actions = [{ action: 'view', title: '👁 View' }];
      } else if (notifType.includes('chat')) {
        actions = [{ action: 'reply', title: '💬 Open Chat' }];
      }

      options = {
        body,
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-192x192.png',
        tag: data.tag || `eatalyft-${notifType || Date.now()}`,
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

// Notification click: focus/open the correct page, handle action buttons
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const notifData = event.notification.data || {};
  const action = event.action;

  let url = notifData.url || '/dashboard';

  if (action === 'accept' && notifData.rideId) url = `/driver/dashboard`;
  if (action === 'accept' && notifData.jobId) url = `/handyman/dashboard`;
  if (action === 'reply' && notifData.chatId) url = `/chat/${notifData.chatId}`;
  if (action === 'view' && notifData.rideId) url = `/ride/${notifData.rideId}`;
  if (action === 'view' && notifData.orderId) url = `/orders/${notifData.orderId}`;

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

// Notification close tracking (optional analytics hook)
self.addEventListener('notificationclose', () => {
  // Future: log dismissed notifications for engagement analytics
});
