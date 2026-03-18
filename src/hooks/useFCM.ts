'use client';

import { useState, useEffect } from 'react';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { useFirebaseApp, useFirestore, useUser } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useAdmin } from './use-admin';

export const useFCM = () => {
  const [fcmToken, setFcmToken] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | null>(null);
  const [error, setError] = useState<any | null>(null);
  
  const firebaseApp = useFirebaseApp();
  const firestore = useFirestore();
  const { user } = useUser();
  const { isAdmin } = useAdmin();

  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/firebase-messaging-sw.js')
        .then(registration => {
          console.log('Service Worker registered with scope:', registration.scope);
        }).catch(err => {
          console.error('Service Worker registration failed:', err);
        });
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  useEffect(() => {
    const retrieveToken = async () => {
      const VAPID_KEY = process.env.NEXT_PUBLIC_FCM_VAPID_KEY;

      if (!VAPID_KEY) {
          console.warn("VAPID key is missing from environment variables (NEXT_PUBLIC_FCM_VAPID_KEY). Push notifications will be disabled.");
          setError("VAPID key is missing.");
          return;
      }
      
      if (typeof window !== 'undefined' && 
          firebaseApp && 
          firestore && 
          user &&
          (await isSupported()) &&
          'serviceWorker' in navigator)
      {
        try {
          const currentPermission = Notification.permission;
          setNotificationPermission(currentPermission);

          if (currentPermission === 'granted') {
            const messaging = getMessaging(firebaseApp);
            
            const currentToken = await getToken(messaging, { vapidKey: VAPID_KEY });
            
            if (currentToken) {
              setFcmToken(currentToken);

              // Only save FCM tokens for operational roles (drivers, agents, admins, handymen,
              // nannies, vendors, dispatch). Skip regular users — they don't receive push alerts.
              let userDocRef;
              if (isAdmin) {
                userDocRef = doc(firestore, 'users', user.uid);
              } else {
                const OPERATIONAL_COLLECTIONS = [
                  { col: 'drivers',   ref: (uid: string) => doc(firestore, 'drivers',  uid) },
                  { col: 'agents',    ref: (uid: string) => doc(firestore, 'agents',   uid) },
                  { col: 'handymen',  ref: (uid: string) => doc(firestore, 'handymen', uid) },
                  { col: 'nannies',   ref: (uid: string) => doc(firestore, 'nannies',  uid) },
                  { col: 'vendors',   ref: (uid: string) => doc(firestore, 'vendors',  uid) },
                  { col: 'dispatch',  ref: (uid: string) => doc(firestore, 'users',    uid) },
                ];
                for (const { col, ref } of OPERATIONAL_COLLECTIONS) {
                  const snap = await getDoc(doc(firestore, col, user.uid));
                  if (snap.exists()) {
                    userDocRef = ref(user.uid);
                    break;
                  }
                }
                // Regular users are deliberately excluded — no token saved
              }

              if (userDocRef) {
                setDocumentNonBlocking(userDocRef, { fcmToken: currentToken }, { merge: true });
              }
            } else {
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

  }, [firebaseApp, firestore, user, isAdmin]);

  return { fcmToken, notificationPermission, error };
};