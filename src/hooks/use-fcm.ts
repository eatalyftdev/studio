
'use client';

import { useState, useEffect } from 'react';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { useFirebaseApp, useFirestore, useUser } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';

/**
 * Hook to manage FCM device tokens and registration across roles.
 * Supports User, Driver, Agent, and Vendor roles.
 */
export const useFCM = () => {
  const [fcmToken, setFcmToken] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | null>(null);
  const [error, setError] = useState<any | null>(null);
  
  const firebaseApp = useFirebaseApp();
  const firestore = useFirestore();
  const { user } = useUser();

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
            // Determine which collection to update based on user role
            const rolesToCheck = ['admins', 'drivers', 'agents', 'vendors', 'users'];
            let targetCollection = 'users';

            // Sequential check to find the active role document
            for (const role of rolesToCheck) {
                const docRef = doc(firestore, role, user.uid);
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    targetCollection = role;
                    break;
                }
            }

            const profileRef = doc(firestore, targetCollection, user.uid);
            updateDocumentNonBlocking(profileRef, { 
                fcmToken: currentToken,
                lastDeviceSync: new Date().toISOString()
            });
            
            console.log(`FCM: Registered token for ${user.uid} in [${targetCollection}]`);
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

  }, [firebaseApp, firestore, user]);

  return { fcmToken, notificationPermission, error };
};
