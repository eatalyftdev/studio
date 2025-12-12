
// Give the service worker a name
self.addEventListener('install', (event) => {
    console.log('Service Worker: Installing...');
});

self.addEventListener('activate', (event) => {
    console.log('Service Worker: Activating...');
});

// To receive messages in the background, you MUST have a service worker.
// This service worker will be registered by the Firebase SDK automatically.
// The service worker must be in the public directory and named firebase-messaging-sw.js

// Firebase SDKs are not available in the service worker, so you must use the CDN.
importScripts('https://www.gstatic.com/firebasejs/10.12.3/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.3/firebase-messaging-compat.js');

// IMPORTANT: Replace this with your project's web config.
const firebaseConfig = {
    apiKey: "AIzaSyCTtGU9d_MXrPz0WjmpT1dPPjQe0N4ZKJY",
    authDomain: "studio-5970129460-290fb.firebaseapp.com",
    projectId: "studio-5970129460-290fb",
    storageBucket: "studio-5970129460-290fb.appspot.com",
    messagingSenderId: "36525718166",
    appId: "1:36525718166:web:62e3ed6d5ebc82e98760b7",
    measurementId: "G-XXXXXXXXXX" // Optional
};


firebase.initializeApp(firebaseConfig);

const messaging = firebase.messaging();

// This is the magic that handles all incoming messages.
messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: '/icons/icon-192x192.png', // Default icon
    data: payload.data // This allows you to pass data to the client when the notification is clicked
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

// Handle notification click
self.addEventListener('notificationclick', (event) => {
  console.log('Notification clicked: ', event.notification);
  event.notification.close();

  const urlToOpen = event.notification.data.chatId 
    ? `/chat/${event.notification.data.chatId}`
    : '/dashboard';
  
  event.waitUntil(
    clients.openWindow(urlToOpen)
  );
});
