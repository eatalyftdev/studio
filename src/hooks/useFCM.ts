'use client';

import { useState, useEffect } from 'react';
import { getMessaging, getToken } from 'firebase/messaging';
import { useFirebaseApp, useFirestore, useUser } from '@/firebase';
import { doc } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';

export const useFCM = () => {
  const [fcmToken, setFcmToken] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | null>(null);
  const [error, setError] = useState<any | null>(null);
  
  const firebaseApp = useFirebaseApp();
  const firestore = useFirestore();
  const { user } = useUser();

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  useEffect(() => {
    const retrieveToken = async () => {
      if (typeof window !== 'undefined' && firebaseApp && 'serviceWorker' in navigator && firestore && user) {
        try {
          const permission = await Notification.requestPermission();
          setNotificationPermission(permission);

          if (permission === 'granted') {
            const messaging = getMessaging(firebaseApp);
            const VAPID_KEY = process.env.NEXT_PUBLIC_FCM_VAPID_KEY;

            if (!VAPID_KEY) {
              throw new Error("VAPID key is missing from environment variables.");
            }

            const currentToken = await getToken(messaging, { vapidKey: VAPID_KEY });
            if (currentToken) {
              setFcmToken(currentToken);
              // Save token to Firestore
              const userDocRef = doc(firestore, 'users', user.uid);
              setDocumentNonBlocking(userDocRef, { fcmToken: currentToken }, { merge: true });
            } else {
              setError('No registration token available. Request permission to generate one.');
            }
          } else {
             setError('Notification permission denied.');
          }
        } catch (err) {
          console.error('An error occurred while retrieving token. ', err);
          setError(err);
        }
      }
    };

    if (user) {
        retrieveToken();
    }

  }, [firebaseApp, firestore, user]);

  return { fcmToken, notificationPermission, error };
};
