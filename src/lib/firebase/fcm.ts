'use client'

import { getToken, onMessage } from 'firebase/messaging'
import { getFirebaseMessaging } from './client'

const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY

export async function getFCMToken(): Promise<string | null> {
  try {
    if (typeof window === 'undefined') return null
    if (!('Notification' in window))   return null

    const permission = await Notification.requestPermission()
    if (permission !== 'granted') return null

    const messaging = await getFirebaseMessaging()
    if (!messaging) return null

    const token = await getToken(messaging, { vapidKey: VAPID_KEY })
    return token ?? null
  } catch (err) {
    console.error('FCM token error:', err)
    return null
  }
}

export async function onForegroundMessage(
  callback: (payload: any) => void
): Promise<() => void> {
  if (typeof window === 'undefined') return () => {}
  const messaging = await getFirebaseMessaging()
  if (!messaging) return () => {}
  return onMessage(messaging, callback)
}
