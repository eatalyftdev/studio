'use client';

import { firebaseConfig } from '@/firebase/config';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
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
    // Attempt to retrieve existing Firestore instance
    firestore = getFirestore(firebaseApp);
  } catch (e) {
    // If not initialized, perform a hardened initialization with Long Polling enabled.
    // This is critical for stability in cloud-based development environments (proxies/firewalls).
    firestore = initializeFirestore(firebaseApp, {
      experimentalForceLongPolling: true,
    });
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
