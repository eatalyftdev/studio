'use client';

import { useState, useEffect } from 'react';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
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
      // Check for all requirements before proceeding
      if (typeof window !== 'undefined' && 
          firebaseApp && 
          firestore && 
          user &&
          (await isSupported()) && // Ensure messaging is supported
          'serviceWorker' in navigator)
      {
        try {
          const currentPermission = Notification.permission;
          setNotificationPermission(currentPermission);

          if (currentPermission === 'granted') {
            const messaging = getMessaging(firebaseApp);
            const VAPID_KEY = process.env.NEXT_PUBLIC_FCM_VAPID_KEY;

            if (!VAPID_KEY) {
              throw new Error("VAPID key is missing from environment variables (NEXT_PUBLIC_FCM_VAPID_KEY).");
            }

            const currentToken = await getToken(messaging, { vapidKey: VAPID_KEY });
            
            if (currentToken) {
              setFcmToken(currentToken);
              // Save token to Firestore for the current user and for drivers.
              // This assumes a user might also be a driver.
              const userDocRef = doc(firestore, 'users', user.uid);
              setDocumentNonBlocking(userDocRef, { fcmToken: currentToken }, { merge: true });
              
              const driverDocRef = doc(firestore, 'drivers', user.uid);
              setDocumentNonBlocking(driverDocRef, { fcmToken: currentToken }, { merge: true });

            } else {
              // This can happen if there's an issue with the service worker or other configurations.
              setError('No registration token available. Request permission to generate one.');
            }
          }
        } catch (err) {
          console.error('An error occurred while retrieving FCM token.', err);
          setError(err);
        }
      }
    };

    retrieveToken();

  }, [firebaseApp, firestore, user]); // Reruns when dependencies change, e.g., when user logs in.

  return { fcmToken, notificationPermission, error };
};
