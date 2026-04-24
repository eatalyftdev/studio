'use client';

import { firebaseConfig } from '@/firebase/config';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { getAnalytics, isSupported, Analytics } from 'firebase/analytics';

/**
 * Initializes the Firebase Client SDK.
 * Optimized to silently fallback between environment-injected config 
 * and the static config object to ensure smooth builds and deployments.
 */
export function initializeFirebase() {
  if (getApps().length > 0) {
    return getSdks(getApp());
  }

  let firebaseApp;
  try {
    // 1. Attempt zero-config initialization (Firebase App Hosting)
    // We suppress the warning for build-time static generation.
    firebaseApp = initializeApp();
  } catch (e) {
    // 2. Silent fallback to static configuration
    try {
      firebaseApp = initializeApp(firebaseConfig);
    } catch (innerError) {
      if (getApps().length > 0) {
        firebaseApp = getApp();
      } else {
        // Fail only if we truly cannot initialize either way.
        throw innerError;
      }
    }
  }

  return getSdks(firebaseApp);
}

/**
 * Returns the Firebase service instances for a given FirebaseApp.
 * Includes connection hardening for Firestore to handle cloud environment constraints.
 */
export function getSdks(firebaseApp: FirebaseApp) {
  let firestore;
  try {
    // initializeFirestore must be called before getFirestore to apply custom settings.
    // It throws if Firestore was already initialized for this app instance — that's the
    // expected path on subsequent calls (e.g. hot-reload, re-render).
    firestore = initializeFirestore(firebaseApp, {
      experimentalForceLongPolling: true, // stability in proxied/cloud environments
      localCache: persistentLocalCache({  // offline write durability across navigations
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch (e) {
    // Firestore already initialized — retrieve the existing instance
    firestore = getFirestore(firebaseApp);
  }

  const auth = getAuth(firebaseApp);
  // Explicitly persist auth across browser sessions so users never need to re-login
  setPersistence(auth, browserLocalPersistence).catch(() => {});

  return {
    firebaseApp,
    auth,
    firestore
  };
}

/**
 * Safely initializes Analytics only if supported in the current environment.
 */
export async function initializeAnalytics(app: FirebaseApp): Promise<Analytics | null> {
  if (typeof window !== 'undefined') {
    const supported = await isSupported();
    if (supported) {
      return getAnalytics(app);
    }
  }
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
