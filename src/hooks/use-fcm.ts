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
    const retrieveToken = async () => {
      // 1. Check for VAPID Key
      const VAPID_KEY = process.env.NEXT_PUBLIC_FCM_VAPID_KEY;

      if (!VAPID_KEY) {
          console.warn("FCM: NEXT_PUBLIC_FCM_VAPID_KEY is not defined. Device registration skipped.");
          return;
      }
      
      // 2. Browser Environment Check
      if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

      try {
        const supported = await isSupported();
        if (!supported) return;

        const currentPermission = Notification.permission;
        setNotificationPermission(currentPermission);

        if (currentPermission === 'granted' && user && firestore) {
          const messaging = getMessaging(firebaseApp);
          
          // 3. Explicitly register and wait for service worker
          const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
            scope: '/firebase-cloud-messaging-push-scope'
          });
          
          // Wait for service worker to be ready
          const readyReg = await navigator.serviceWorker.ready;
          
          // 4. Request Token
          const currentToken = await getToken(messaging, { 
            vapidKey: VAPID_KEY,
            serviceWorkerRegistration: readyReg
          });
          
          if (currentToken) {
            setFcmToken(currentToken);

            // 5. Intelligent Role-Based Registration
            // We check multiple collections to find where to store this device token
            const roles = ['admins', 'agents', 'drivers', 'users'];
            let registrationCollection = 'users'; // Default

            for (const role of roles) {
                const docSnap = await getDoc(doc(firestore, role, user.uid));
                if (docSnap.exists()) {
                    registrationCollection = role;
                    break;
                }
            }

            const userDocRef = doc(firestore, registrationCollection, user.uid);
            setDocumentNonBlocking(userDocRef, { 
                fcmToken: currentToken,
                lastDeviceSync: new Date().toISOString()
            }, { merge: true });
            
            console.log(`FCM: Registered device token for ${user.uid} in ${registrationCollection}`);
          }
        }
      } catch (err) {
        console.error('FCM: Token retrieval failed:', err);
        setError(err);
      }
    };

    if (user && firestore) {
        retrieveToken();
    }

  }, [firebaseApp, firestore, user, isAdmin]);

  return { fcmToken, notificationPermission, error };
};
