'use client';

import { useState, useEffect } from 'react';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { useFirebaseApp, useFirestore, useUser } from '@/firebase';
import { doc, getDoc, arrayUnion, serverTimestamp } from 'firebase/firestore';
import { updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useAdmin } from './use-admin';

/**
 * @fileOverview Hardened FCM Token Manager.
 * Optimized for multi-device support and role-based operational nodes.
 */
export const useFCM = () => {
  const [fcmToken, setFcmToken] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | null>(null);
  const [error, setError] = useState<any | null>(null);
  
  const firebaseApp = useFirebaseApp();
  let firestore: ReturnType<typeof useFirestore> | null = null;
  try { firestore = useFirestore(); } catch { firestore = null; }
  const { user } = useUser();
  const { isAdmin } = useAdmin();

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

        if (currentPermission === 'granted' && user && firestore && firebaseApp) {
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
            const operationalRoles = ['drivers', 'agents', 'vendors', 'handymen', 'nannies', 'hotels', 'agencies'];
            let resolvedCollection: string | null = null;

            if (isAdmin) {
                resolvedCollection = 'users'; // Admins are in the users collection
            } else {
                for (const role of operationalRoles) {
                    const snap = await getDoc(doc(firestore, role, user.uid));
                    if (snap.exists()) {
                        resolvedCollection = role;
                        break;
                    }
                }
            }

            if (!resolvedCollection) {
                if (process.env.NODE_ENV !== 'production') console.log('[EataSync] Non-operational role — FCM persistence skipped.');
                return;
            }

            const identityRef = doc(firestore, resolvedCollection, user.uid);
            
            // 🚀 MULTI-TOKEN EVOLUTION
            // We use arrayUnion to support multiple devices, while keeping the legacy fcmToken for backward compatibility.
            updateDocumentNonBlocking(identityRef, { 
                fcmToken: currentToken, // Legacy: last device registered
                fcmTokens: arrayUnion(currentToken), // New: all active devices
                lastSeen: serverTimestamp(),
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

  }, [firebaseApp, firestore, user, isAdmin]);

  return { fcmToken, notificationPermission, error };
};

