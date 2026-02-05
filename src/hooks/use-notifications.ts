'use client';
import { useEffect } from 'react';
import { getMessaging, onMessage } from 'firebase/messaging';
import { useFirebaseApp } from '@/firebase';
import { useToast } from '@/hooks/use-toast';

export function useNotifications() {
  const app = useFirebaseApp();
  const { toast } = useToast();

  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && app) {
      const messaging = getMessaging(app);
      
      const unsubscribe = onMessage(messaging, (payload) => {
        console.log('Foreground message received.', payload);
        
        toast({
          title: payload.notification?.title,
          description: payload.notification?.body,
        });

        // Optional: Play a sound for foreground notifications
        const notificationSound = new Audio('/notification.mp3');
        notificationSound.play().catch(e => console.error("Audio play failed:", e));
      });

      return () => {
        unsubscribe(); // Unsubscribe from the onMessage event
      };
    }
  }, [app, toast]);

  // This hook doesn't need to return anything, it just sets up a listener.
}
