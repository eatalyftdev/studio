importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

// This config should ideally match your src/firebase/config.ts
const firebaseConfig = {
  "projectId": "studio-5970129460-290fb",
  "appId": "1:36525718166:web:62e3ed6d5ebc82e98760b7",
  "apiKey": "AIzaSyCTtGU9d_MXrPz0WjmpT1dPPjQe0N4ZKJY",
  "authDomain": "studio-5970129460-290fb.firebaseapp.com",
  "messagingSenderId": "36525718166"
};

firebase.initializeApp(firebaseConfig);

const messaging = firebase.messaging();

// Background Message Handler
messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: '/icons/icon-192x192.png',
    data: payload.data
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
