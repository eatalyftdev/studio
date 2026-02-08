'use client';

import { useEffect } from 'react';
import { getMessaging, onMessage, isSupported } from 'firebase/messaging';
import { useFirebaseApp } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { playNotificationSound } from '@/lib/sound';

/**
 * Hook to listen for FCM foreground messages and trigger
 * platform-wide auditory and visual alerts.
 */
export function useNotifications() {
  const app = useFirebaseApp();
  const { toast } = useToast();

  useEffect(() => {
    const setupListener = async () => {
        if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !app) return;
        
        const supported = await isSupported();
        if (!supported) return;

        try {
            const messaging = getMessaging(app);
            
            const unsubscribe = onMessage(messaging, (payload) => {
                console.log('FCM Foreground message received:', payload);
                
                toast({
                    title: payload.notification?.title || 'Eatalyft Alert',
                    description: payload.notification?.body || 'New update available.',
                });

                // Trigger the unified platform sound
                playNotificationSound();
            });

            return unsubscribe;
        } catch (err) {
            console.error('FCM: Failed to setup foreground listener:', err);
        }
    };

    let unsubscribePromise = setupListener();

    return () => {
        unsubscribePromise.then(unsub => unsub?.());
    };
  }, [app, toast]);
}
