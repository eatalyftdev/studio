// Import the Firebase app and messaging modules
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCTtGU9d_MXrPz0WjmpT1dPPjQe0N4ZKJY",
  authDomain: "studio-5970129460-290fb.firebaseapp.com",
  projectId: "studio-5970129460-290fb",
  storageBucket: "studio-5970129460-290fb.appspot.com",
  messagingSenderId: "36525718166",
  appId: "1:36525718166:web:62e3ed6d5ebc82e98760b7"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app);

onBackgroundMessage(messaging, (payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);

  if (payload.notification) {
      const notificationTitle = payload.notification.title || 'New Ride Request';
      const notificationOptions = {
        body: payload.notification.body || 'A new ride is available nearby.',
        icon: '/icons/icon-192x192.png',
        badge: '/icons/badge.png',
        sound: '/notification.mp3', // Path to your sound file
        vibrate: [200, 100, 200],
        tag: 'ride-request',
        renotify: true,
        actions: [
            { action: 'view-ride', title: 'View Ride' }
        ]
      };
    
      self.registration.showNotification(notificationTitle, notificationOptions);
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'view-ride') {
      // This will focus on an open tab of your app or open a new one.
      event.waitUntil(
          clients.openWindow('/driver/dashboard')
      );
  }
}, false);
