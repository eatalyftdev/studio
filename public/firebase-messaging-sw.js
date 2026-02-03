// Give the service worker access to Firebase Messaging.
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

// Initialize the Firebase app in the service worker.
// This needs to match your project's messagingSenderId.
firebase.initializeApp({
  messagingSenderId: "36525718166"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  const notificationTitle = payload.notification.title || 'Eatalyft Update';
  const notificationOptions = {
    body: payload.notification.body || 'You have a new update.',
    icon: 'https://picsum.photos/seed/eatalyft-192/192/192',
    data: payload.data
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});