'use client';

import { useState, useEffect } from 'react';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { useFirebaseApp, useFirestore, useUser } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';

/**
 * @fileOverview Hardened FCM Token Manager.
 * Optimized for role-based persistent identity nodes.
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
      const VAPID_KEY = process.env.NEXT_PUBLIC_FCM_VAPID_KEY;

      if (!VAPID_KEY) {
          console.warn("FCM: NEXT_PUBLIC_FCM_VAPID_KEY missing. Grid alerts deactivated.");
          return;
      }
      
      if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

      try {
        const supported = await isSupported();
        if (!supported) return;

        let currentPermission = Notification.permission;
        setNotificationPermission(currentPermission);

        // Request notification permission if not yet decided
        if (currentPermission === 'default') {
          currentPermission = await Notification.requestPermission();
          setNotificationPermission(currentPermission);
        }

        if (currentPermission === 'granted' && user && firestore) {
          const messaging = getMessaging(firebaseApp);
          const readyReg = await navigator.serviceWorker.ready;
          
          const currentToken = await getToken(messaging, { 
            vapidKey: VAPID_KEY,
            serviceWorkerRegistration: readyReg
          });
          
          if (currentToken) {
            setFcmToken(currentToken);

            // 🛡️ OPERATIONAL ROLE-BASED IDENTITY SYNC
            // Only persist FCM tokens for field operatives and admin staff.
            // Regular users are excluded — availability tracking is for operational roles only.
            const operationalRoles = ['admins', 'drivers', 'agents', 'vendors', 'handymen', 'nannies', 'hotels', 'agencies'];
            let resolvedCollection: string | null = null;

            for (const role of operationalRoles) {
                const snap = await getDoc(doc(firestore, role, user.uid));
                if (snap.exists()) {
                    resolvedCollection = role;
                    break;
                }
            }

            if (!resolvedCollection) {
                console.log('[EataSync] Regular user — FCM token persistence skipped (non-operational role).');
                return;
            }

            const identityRef = doc(firestore, resolvedCollection, user.uid);
            updateDocumentNonBlocking(identityRef, { 
                fcmToken: currentToken,
                lastSeen: new Date(),
                pwaInstalled: window.matchMedia('(display-mode: standalone)').matches
            });
            
            console.log(`[EataSync] Token persists in [${resolvedCollection}] Node.`);
          }
        }
      } catch (err) {
        console.error('FCM: Sync Error:', err);
        setError(err);
      }
    };

    if (user && firestore) {
        retrieveToken();
    }

  }, [firebaseApp, firestore, user]);

  return { fcmToken, notificationPermission, error };
};
