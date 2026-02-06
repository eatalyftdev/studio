
importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-messaging-compat.js');

// These credentials should match your firebaseConfig in src/firebase/config.ts
firebase.initializeApp({
  apiKey: "AIzaSyCTtGU9d_MXrPz0WjmpT1dPPjQe0N4ZKJY",
  authDomain: "studio-5970129460-290fb.firebaseapp.com",
  projectId: "studio-5970129460-290fb",
  messagingSenderId: "36525718166",
  appId: "1:36525718166:web:62e3ed6d5ebc82e98760b7"
});

const messaging = firebase.messaging();

// Handle background messages
messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);

  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    data: payload.data,
    tag: payload.data?.type || 'general-notification',
    renotify: true,
    requireInteraction: true,
    // Note: sound property in showNotification is largely ignored by modern browsers 
    // but handled via the 'android' and 'apns' keys in the server-side payload.
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

// Handle notification click to redirect to appropriate route
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data;
  let targetUrl = '/dashboard';

  if (data) {
    if (data.type === 'ride_accepted' || data.type === 'ride_update') {
      targetUrl = `/ride/${data.rideId}`;
    } else if (data.type === 'new_order' || data.type === 'order_update') {
      targetUrl = `/vendor/orders`;
    } else if (data.type === 'parcel_update' || data.type === 'new_delivery_request') {
      targetUrl = `/parcel/${data.parcelId || data.orderId}`;
    } else if (data.type === 'chat_message') {
      targetUrl = `/chat/${data.chatId}`;
    }
  }

  event.waitUntil(
    clients.matchAll({ type: 'window' }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(targetUrl) && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
