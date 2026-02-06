'use client';

import { firebaseConfig } from '@/firebase/config';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

/**
 * Initializes the Firebase Client SDK.
 * Handles the singleton pattern and falls back to a static configuration
 * if automatic initialization (e.g., via Firebase App Hosting) fails.
 */
export function initializeFirebase() {
  if (getApps().length > 0) {
    return getSdks(getApp());
  }

  let firebaseApp;
  try {
    // 1. Attempt zero-config initialization.
    // This succeeds in environments like Firebase App Hosting where config is injected.
    firebaseApp = initializeApp();
  } catch (e) {
    // 2. Fallback to static configuration object.
    // We suppress the error from the first attempt as it is expected in non-Hosting environments.
    try {
      firebaseApp = initializeApp(firebaseConfig);
    } catch (innerError) {
      // 3. Final safety check: if another initialization occurred concurrently.
      if (getApps().length > 0) {
        firebaseApp = getApp();
      } else {
        // If it still fails, log the definitive error and rethrow.
        console.error('Firebase Client SDK failed to initialize:', innerError);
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

export * from './provider';
export * from './client-provider';
export * from './firestore/use-collection';
export * from './firestore/use-doc';
export * from './non-blocking-updates';
export * from './non-blocking-login';
export * from './errors';
export * from './error-emitter';
