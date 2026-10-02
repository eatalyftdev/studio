'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import type { FirebaseApp } from '@firebase/app';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { firebaseConfig } from '@/firebase/config';
import { FIRESTORE_DATABASE_ID } from '@/lib/firebase/database-id';

/**
 * Initializes the Firebase Firestore client (Auth is now Supabase).
 */
export function initializeFirebase() {
  if (getApps().length > 0) {
    return getSdks(getApp());
  }

  let firebaseApp: FirebaseApp;
  try {
    firebaseApp = initializeApp();
  } catch {
    try {
      firebaseApp = initializeApp(firebaseConfig);
    } catch {
      if (getApps().length > 0) {
        firebaseApp = getApp();
      } else {
        throw new Error('[Firebase] Could not initialize Firebase app');
      }
    }
  }

  return getSdks(firebaseApp);
}

export function getSdks(firebaseApp: FirebaseApp) {
  let firestore;
  try {
    firestore = initializeFirestore(firebaseApp, {
      experimentalForceLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    }, FIRESTORE_DATABASE_ID);
  } catch {
    firestore = getFirestore(firebaseApp, FIRESTORE_DATABASE_ID);
  }

  return { firebaseApp, firestore };
}

/** Stub — analytics not used in Supabase era */
export async function initializeAnalytics(_app: FirebaseApp) {
  return null;
}

export * from './provider';
export * from './client-provider';
export * from './firestore/use-collection';
export * from './firestore/use-doc';
export * from './non-blocking-updates';
export * from './non-blocking-login';
export * from './errors';
export * from './error-emitter';
