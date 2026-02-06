// Firebase Messaging Service Worker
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

// Background message handler
messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    tag: payload.data?.type || 'eatalyft-notification',
    data: payload.data,
    // Sound is handled by the OS for high priority notifications
    // but we include the action hint here
    actions: [
      { action: 'open', title: 'Open Eatalyft' }
    ]
  };

  return self.registration.showNotification(notificationTitle, notificationOptions);
});

// Handle notification click
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  
  const data = event.notification.data;
  let url = '/dashboard';

  if (data) {
    if (data.type === 'new_ride_request') url = '/driver/dashboard';
    else if (data.type === 'ride_accepted') url = `/ride/${data.rideId}`;
    else if (data.type === 'new_delivery_request') url = '/agent/dashboard';
    else if (data.type === 'chat_message') url = `/chat/${data.chatId}`;
  }

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let i = 0; i < windowClients.length; i++) {
        const client = windowClients[i];
        if (client.url === url && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(url);
      }
    })
  );
});
