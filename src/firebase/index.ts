'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import type { FirebaseApp } from '@firebase/app';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { firebaseConfig } from '@/firebase/config';
import { FIRESTORE_DATABASE_ID, assertFirestoreDatabaseForEnvironment, firebaseDeploymentEnvironment } from '@/lib/firebase/database-id';

/**
 * Initializes the Firebase client SDKs used by the application.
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
  const databaseId = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID?.trim() || FIRESTORE_DATABASE_ID;
  const environment = firebaseDeploymentEnvironment(
    process.env.NEXT_PUBLIC_EATALYFT_ENVIRONMENT,
    process.env.NODE_ENV,
  );
  assertFirestoreDatabaseForEnvironment(environment, databaseId);

  let firestore;
  try {
    firestore = initializeFirestore(firebaseApp, {
      experimentalForceLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    }, databaseId);
  } catch {
    firestore = getFirestore(firebaseApp, databaseId);
  }

  return { firebaseApp, firestore };
}

/** Analytics is currently disabled for the Firebase client. */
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
