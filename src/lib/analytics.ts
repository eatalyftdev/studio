'use client';

import { collection, addDoc, serverTimestamp, getFirestore } from 'firebase/firestore';
import { getApp } from 'firebase/app';
import { FIRESTORE_DATABASE_ID } from './firebase/database-id';

function getDb() {
  try {
    return getFirestore(getApp(), FIRESTORE_DATABASE_ID);
  } catch {
    return null;
  }
}

export async function trackPWAInstall(action: 'button_click' | 'installed' | 'dismissed') {
  try {
    const db = getDb();
    if (!db) return;
    await addDoc(collection(db, 'analytics', 'pwa', 'events'), {
      action,
      timestamp: serverTimestamp(),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      page: typeof window !== 'undefined' ? window.location.pathname : '',
    });
  } catch {
  }
}

export async function trackPageView(page: string) {
  try {
    const db = getDb();
    if (!db) return;
    await addDoc(collection(db, 'analytics', 'pageviews', 'events'), {
      page,
      timestamp: serverTimestamp(),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      referrer: typeof document !== 'undefined' ? document.referrer : '',
    });
  } catch {
  }
}
