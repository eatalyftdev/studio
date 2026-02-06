importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

// This service worker handles background push notifications.
// It is critical for the "Ping" system to work across all ecosystem roles.

firebase.initializeApp({
  apiKey: "AIzaSyCTtGU9d_MXrPz0WjmpT1dPPjQe0N4ZKJY",
  projectId: "studio-5970129460-290fb",
  appId: "1:36525718166:web:62e3ed6d5ebc82e98760b7",
  messagingSenderId: "36525718166"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Background message received: ', payload);
  
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    data: payload.data,
    tag: payload.data?.type || 'general-alert',
    renotify: true,
    vibrate: [200, 100, 200],
    actions: [
      { action: 'open_app', title: 'Open Eatalyft' }
    ]
  };

  return self.registration.showNotification(notificationTitle, notificationOptions);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  
  const data = event.notification.data;
  let targetUrl = '/dashboard';

  if (data?.type === 'chat_message') {
    targetUrl = `/chat/${data.chatId}`;
  } else if (data?.type === 'new_ride_request' || data?.type === 'ride_accepted') {
    targetUrl = data.rideId ? `/ride/${data.rideId}` : '/dashboard';
  } else if (data?.type === 'new_delivery_request') {
    targetUrl = data.parcelId ? `/parcel/${data.parcelId}` : '/agent/dashboard';
  }

  event.waitUntil(
    clients.matchAll({ type: 'window' }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === targetUrl && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
