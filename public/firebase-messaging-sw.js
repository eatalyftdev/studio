// Import and configure the Firebase SDK
importScripts('https://www.gstatic.com/firebasejs/9.15.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.15.0/firebase-messaging-compat.js');

// This config is pulled from the web app's config
const firebaseConfig = {
    "projectId": "studio-5970129460-290fb",
    "appId": "1:36525718166:web:62e3ed6d5ebc82e98760b7",
    "apiKey": "AIzaSyCTtGU9d_MXrPz0WjmpT1dPPjQe0N4ZKJY",
    "authDomain": "studio-5970129460-290fb.firebaseapp.com",
    "measurementId": "",
    "messagingSenderId": "36525718166"
};

firebase.initializeApp(firebaseConfig);

const messaging = firebase.messaging();

// Handle incoming messages when the app is in the background or closed
messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);

  const notificationTitle = payload.notification.title || 'New Ride Request';
  const notificationOptions = {
    body: payload.notification.body || 'A new ride is available nearby.',
    icon: '/icons/icon-192x192.png', // App icon
    sound: '/notification.mp3', // Path to the notification sound
    vibrate: [200, 100, 200], // Vibration pattern
    data: {
      rideId: payload.data.rideId,
      url: `/driver/ride/${payload.data.rideId}`
    }
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

// Handle notification click
self.addEventListener('notificationclick', (event) => {
  event.notification.close(); // Close the notification
  const urlToOpen = event.notification.data.url || '/driver/dashboard';

  event.waitUntil(
    clients.matchAll({
      type: 'window'
    }).then((clientList) => {
      // If a window for the app is already open, focus it
      for (const client of clientList) {
        if (client.url === '/' && 'focus' in client) {
          return client.focus();
        }
      }
      // Otherwise, open a new window
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    })
  );
});
