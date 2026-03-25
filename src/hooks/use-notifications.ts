'use client';

import { useEffect } from 'react';
import { getMessaging, onMessage, isSupported } from 'firebase/messaging';
import { useFirebaseApp } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { playNotificationSound } from '@/lib/sound';
import { useRouter } from 'next/navigation';
import { ToastAction } from '@/components/ui/toast';
import React from 'react';

/**
 * @fileOverview EataLyft Foreground Notification Handler.
 *
 * Listens for FCM messages while the app is open (foreground).
 * - Plays a notification sound.
 * - Shows an actionable toast that navigates to the mission page on tap.
 * - Background messages are handled by firebase-messaging-sw.js.
 */

function resolveUrl(data: Record<string, string> | undefined): string | null {
  if (!data) return null;
  const t = data.type || '';

  if (t === 'chat' || t === 'chat_message' || data.chatId) return `/chat/${data.chatId || ''}`;
  if (t === 'new_ride_request')     return '/driver/dashboard';
  if (t === 'ride_accepted')        return data.rideId ? `/ride/${data.rideId}` : null;
  if (t === 'new_delivery_request') return '/agent/dashboard';
  if (t === 'delivery_accepted')    return data.deliveryId ? `/agent/delivery/${data.deliveryId}` : null;
  if (t === 'new_food_order')       return '/vendor/orders';
  if (t === 'new_handyman_job')     return '/handyman/dashboard';
  if (t === 'handyman_job_update')  return data.jobId ? `/handyman/mission/${data.jobId}` : null;
  if (t === 'new_nanny_job')        return '/nanny/dashboard';
  if (t === 'nanny_job_update')     return data.missionId ? `/nanny/mission/${data.missionId}` : null;
  if (t === 'parcel_update')        return data.parcelId ? `/track/${data.parcelId}` : null;
  if (data.url)                     return data.url;

  return null;
}

export function useNotifications() {
  const app = useFirebaseApp();
  const { toast } = useToast();
  const router = useRouter();

  useEffect(() => {
    const setupListener = async () => {
      if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !app) return;

      const supported = await isSupported();
      if (!supported) return;

      try {
        const messaging = getMessaging(app);

        const unsubscribe = onMessage(messaging, (payload) => {
          const title       = payload.notification?.title || 'EataLyft Alert';
          const description = payload.notification?.body  || 'New update available.';
          const data        = payload.data as Record<string, string> | undefined;
          const url         = resolveUrl(data);

          playNotificationSound();

          (toast as (props: Record<string, any>) => void)({
            title,
            description,
            duration: 8000,
            ...(url
              ? {
                  action: React.createElement(
                    ToastAction,
                    { altText: 'Open', onClick: () => router.push(url) },
                    'Open'
                  ),
                }
              : {}),
          });
        });

        return unsubscribe;
      } catch (err) {
        console.error('[EataNotify] Foreground listener failed:', err);
      }
    };

    const promise = setupListener();
    return () => {
      promise.then((unsub) => unsub?.());
    };
  }, [app, toast, router]);
}
