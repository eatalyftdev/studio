// This file should be in the public directory

// Scripts for firebase and firebase messaging
importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-messaging-compat.js');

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
firebase.initializeApp(firebaseConfig);

// Retrieve an instance of Firebase Messaging so that it can handle background messages.
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: '/logo.png' 
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
