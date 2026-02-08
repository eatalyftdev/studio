'use client';

import { firebaseConfig } from '@/firebase/config';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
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
 */
export function getSdks(firebaseApp: FirebaseApp) {
  return {
    firebaseApp,
    auth: getAuth(firebaseApp),
    firestore: getFirestore(firebaseApp)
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
