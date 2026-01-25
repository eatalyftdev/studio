// This service worker file is intentionally left almost empty.
// It's used by Firebase Cloud Messaging to handle background notifications.

// When you build your project, Firebase's own service worker logic will be
// automatically injected into a file named firebase-messaging-sw.js in your output directory.
// This empty file serves as a placeholder to ensure that your build process
// correctly includes the Firebase service worker.

// You can add custom service worker logic here if needed, but for basic FCM
// functionality, this is all that's required.

self.addEventListener('install', function(event) {
  console.log('FCM Service Worker installing.');
});

self.addEventListener('activate', function(event) {
  console.log('FCM Service Worker activating.');
});

self.addEventListener('push', function(event) {
  console.log('[FCM Service Worker] Push Received.');
  console.log(`[FCM Service Worker] Push had this data: "${event.data.text()}"`);

  if (event.data) {
    const notificationData = event.data.json();
    const title = notificationData.notification.title;
    const options = {
      body: notificationData.notification.body,
      icon: '/logo-color.png' // Make sure you have an icon here
    };
    
    event.waitUntil(self.registration.showNotification(title, options));
  }
});
