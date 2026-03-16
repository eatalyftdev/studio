// EataLyft Firebase Messaging Service Worker
// Handles background push notifications for all roles and mission types.

importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyCTtGU9d_MXrPz0WjmpT1dPPjQe0N4ZKJY",
  authDomain: "studio-5970129460-290fb.firebaseapp.com",
  projectId: "studio-5970129460-290fb",
  storageBucket: "studio-5970129460-290fb.appspot.com",
  messagingSenderId: "36525718166",
  appId: "1:36525718166:web:62e3ed6d5ebc82e98760b7"
});

const messaging = firebase.messaging();

// ─── Deep-link resolver — maps notification payload to in-app URL ───────────
function resolveUrl(data) {
  if (!data) return '/dashboard';
  const t = data.type || '';

  // Chat messages → universal chat page
  if (t === 'chat' || t === 'chat_message' || data.chatId) return `/chat/${data.chatId || ''}`;

  // Rides
  if (t === 'new_ride_request') return '/driver/dashboard';
  if (t === 'ride_accepted')    return data.rideId ? `/ride/${data.rideId}` : '/dashboard';
  if (t === 'ride_cancelled')   return '/driver/dashboard';
  if (t === 'ride_completed')   return data.rideId ? `/ride/${data.rideId}` : '/dashboard';

  // Deliveries / parcels
  if (t === 'new_delivery_request') return '/agent/dashboard';
  if (t === 'delivery_accepted')    return data.deliveryId ? `/agent/delivery/${data.deliveryId}` : '/agent/dashboard';
  if (t === 'delivery_completed')   return '/agent/dashboard';
  if (t === 'parcel_update')        return data.parcelId ? `/track/${data.parcelId}` : '/dashboard';

  // Food orders
  if (t === 'new_food_order')    return '/vendor/orders';
  if (t === 'food_order_update') return data.orderId ? `/orders/${data.orderId}` : '/dashboard';

  // Handyman jobs
  if (t === 'new_handyman_job')    return '/handyman/dashboard';
  if (t === 'handyman_job_update') return data.jobId ? `/handyman/mission/${data.jobId}` : '/handyman/dashboard';

  // Nanny jobs
  if (t === 'new_nanny_job')    return '/nanny/dashboard';
  if (t === 'nanny_job_update') return data.missionId ? `/nanny/mission/${data.missionId}` : '/nanny/dashboard';

  // Service assignment (broadcast)
  if (t === 'service_assigned') return '/dashboard';

  // Admin broadcast
  if (t === 'admin_broadcast') return '/admin/dashboard';

  // Notifications (generic)
  if (data.url) return data.url;

  return '/dashboard';
}

// ─── Background message handler ─────────────────────────────────────────────
messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || payload.data?.title || 'EataLyft';
  const body  = payload.notification?.body  || payload.data?.body  || 'You have a new notification.';
  const data  = payload.data || {};
  const tag   = data.type || 'eatalyft-notification';

  const options = {
    body,
    icon:  '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    tag,
    data: { ...data, url: resolveUrl(data) },
    requireInteraction: ['new_ride_request', 'new_delivery_request', 'new_handyman_job', 'new_nanny_job'].includes(tag),
    vibrate: [200, 100, 200],
  };

  return self.registration.showNotification(title, options);
});

// ─── Notification click → deep-link navigation ───────────────────────────────
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = event.notification.data?.url || resolveUrl(event.notification.data);
  const fullUrl = self.location.origin + targetUrl;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      // If an existing window is already on the target, just focus it
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.focus();
          client.navigate(fullUrl);
          return;
        }
      }
      // Otherwise open a new window
      if (clients.openWindow) return clients.openWindow(fullUrl);
    })
  );
});
