// EataLyft Firebase Messaging Service Worker v2
// Handles ALL background push notifications for every role and mission type.
// Uses Firebase 10.x compat SDK for reliable background delivery.

importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

let messaging;
const messagingReady = fetch('/api/firebase-config', { cache: 'no-store' })
  .then(response => {
    if (!response.ok) throw new Error(`Firebase config request failed: ${response.status}`);
    return response.json();
  })
  .then(config => {
    firebase.initializeApp(config);
    messaging = firebase.messaging();
    return messaging;
  })
  .catch(error => {
    console.error('[Firebase SW] Browser configuration unavailable:', error);
    return null;
  });

// ─── Deep-link resolver — maps every notification type to an in-app URL ───────
function resolveUrl(data) {
  if (!data) return '/dashboard';
  const t = data.type || '';

  // Chat
  if (t === 'chat' || t === 'chat_message' || data.chatId) return '/chat/' + (data.chatId || '');

  // Rides
  if (t === 'new_ride_request' || t === 'ride_request') return '/driver/dashboard';
  if (t === 'ride_accept' || t === 'ride_accepted') return data.rideId ? '/ride/' + data.rideId : '/dashboard';
  if (t === 'ride_start')     return data.rideId ? '/ride/' + data.rideId : '/dashboard';
  if (t === 'ride_complete' || t === 'ride_completed') return data.rideId ? '/ride/' + data.rideId : '/dashboard';
  if (t === 'ride_cancelled') return '/dashboard';

  // Food orders
  if (t === 'order_created' || t === 'new_food_order') return '/vendor/orders';
  if (t === 'order_ready')     return data.orderId ? '/orders/' + data.orderId : '/dashboard';
  if (t === 'order_picked_up') return data.orderId ? '/orders/' + data.orderId : '/dashboard';
  if (t === 'order_delivered') return '/dashboard';
  if (t === 'food_order_update') return data.orderId ? '/orders/' + data.orderId : '/dashboard';

  // Deliveries / parcels
  if (t === 'new_delivery_request') return '/agent/dashboard';
  if (t === 'parcel_pickup')     return data.parcelId ? '/track/' + data.parcelId : '/agent/dashboard';
  if (t === 'parcel_delivered')  return data.parcelId ? '/track/' + data.parcelId : '/dashboard';
  if (t === 'parcel_update')     return data.parcelId ? '/track/' + data.parcelId : '/dashboard';
  if (t === 'delivery_accepted' || t === 'delivery_completed') return '/agent/dashboard';

  // Handyman
  if (t === 'service_assigned' || t === 'new_handyman_job') return data.jobId ? '/handyman/mission/' + data.jobId : '/handyman/dashboard';
  if (t === 'handyman_job_update') return data.jobId ? '/handyman/mission/' + data.jobId : '/handyman/dashboard';

  // Nanny
  if (t === 'new_nanny_job')    return '/nanny/dashboard';
  if (t === 'nanny_job_update') return data.missionId ? '/nanny/mission/' + data.missionId : '/nanny/dashboard';

  // Admin / Broadcast
  if (t === 'admin_broadcast') return '/admin/dashboard';
  if (t === 'broadcast')       return data.url || '/dashboard';

  // Wallet / payments
  if (t === 'payment_received' || t === 'wallet_funded') return '/wallet';

  if (data.url) return data.url;
  return '/dashboard';
}

// ─── Events that warrant requireInteraction = true ────────────────────────────
const HIGH_PRIORITY_TYPES = new Set([
  'new_ride_request', 'ride_request',
  'new_delivery_request',
  'new_handyman_job', 'service_assigned',
  'new_nanny_job',
  'order_created', 'new_food_order',
]);

// ─── Background message handler ───────────────────────────────────────────────
messagingReady.then(activeMessaging => {
  if (!activeMessaging) return;
  activeMessaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || payload.data?.title || 'EataLyft';
  const body  = payload.notification?.body  || payload.data?.body  || 'You have a new notification.';
  const data  = payload.data || {};
  const tag   = data.type || data.event || 'eatalyft-notification';
  // Unified notify contract (Phase 2): prefer data.deepLink, fall back to legacy url/type map.
  const url   = data.deepLink || data.url || resolveUrl(data);
  try {
    const count = Number(data.unreadCount || 0);
    if (typeof self.navigator !== 'undefined' && self.navigator.setAppBadge && count > 0) self.navigator.setAppBadge(count);
  } catch { /* badging best-effort */ }
  const high  = HIGH_PRIORITY_TYPES.has(tag);

  return self.registration.showNotification(title, {
    body,
    icon:  '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    tag,
    data: { ...data, url },
    requireInteraction: high,
    vibrate: high ? [300, 100, 300, 100, 300] : [200, 100, 200],
    actions: high
      ? [{ action: 'open', title: 'View Now' }, { action: 'dismiss', title: 'Dismiss' }]
      : [],
    });
});
});
// ─── Notification click → deep-link navigation ────────────────────────────────
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const targetUrl = event.notification.data?.deepLink || event.notification.data?.url || resolveUrl(event.notification.data);
  const fullUrl   = self.location.origin + targetUrl;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.focus();
          if ('navigate' in client) client.navigate(fullUrl);
          return;
        }
      }
      if (clients.openWindow) return clients.openWindow(fullUrl);
    })
  );
});

// ─── Raw Web Push fallback (no FCM wrapper) ───────────────────────────────────
self.addEventListener('push', (event) => {
  if (!event.data) return;
  try {
    const data = event.data.json();
    const title = data.notification?.title || data.title || 'EataLyft';
    const body  = data.notification?.body  || data.body  || 'New update available.';
    const d     = data.data || {};
    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        icon:  '/icons/icon-192x192.png',
        badge: '/icons/icon-192x192.png',
        tag:   d.type || 'eatalyft-push',
        data:  { ...d, url: resolveUrl(d) },
        vibrate: [200, 100, 200],
      })
    );
  } catch {
    event.waitUntil(
      self.registration.showNotification('EataLyft', {
        body: event.data.text(),
        icon: '/icons/icon-192x192.png',
      })
    );
  }
});
