
/**
 * @fileOverview A centralized utility for initializing and accessing the Firebase Admin SDK.
 * This ensures that the SDK is initialized only once per server instance.
 * It supports both local file-based initialization and environment-variable based configuration for Vercel.
 */

import * as admin from 'firebase-admin';
import { App } from 'firebase-admin/app';

let app: App;

if (!admin.apps.length) {
  try {
    let credential;

    // 1. Try to load from environment variable (Best for Vercel/Production)
    if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
      try {
        const serviceAccountValue = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
        credential = admin.credential.cert(serviceAccountValue);
      } catch (parseError) {
        console.error("Error parsing FIREBASE_SERVICE_ACCOUNT_KEY environment variable:", parseError);
      }
    }

    // 2. Fallback to local file if environment variable is not set (Local Development)
    if (!credential) {
      try {
        // We use a dynamic require here to prevent build errors if the file is missing in production
        const serviceAccount = require('@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json');
        credential = admin.credential.cert(serviceAccount);
      } catch (fileError) {
        console.warn("Local service account file not found. Ensure FIREBASE_SERVICE_ACCOUNT_KEY is set in environment.");
      }
    }

    if (!credential) {
      throw new Error("No valid Firebase Admin credentials found. Set FIREBASE_SERVICE_ACCOUNT_KEY.");
    }

    app = admin.initializeApp({
      credential,
      // Ensure the databaseURL is provided for RTDB operations
      databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || `https://${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}-default-rtdb.firebaseio.com`
    });
    
    console.log('Firebase Admin SDK initialized successfully.');
  } catch (error: any) {
    console.error("Error initializing Firebase Admin SDK:", error);
    if (!/already exists/i.test(error.message)) {
      throw new Error("Failed to initialize Firebase Admin SDK. Check your credentials.");
    }
    app = admin.app();
  }
} else {
  app = admin.app();
}

/**
 * Gets the initialized Firestore database instance.
 * @returns {admin.firestore.Firestore} The Firestore database instance.
 */
export function getDb(): admin.firestore.Firestore {
  return admin.firestore(app);
}

/**
 * Gets the initialized Cloud Messaging instance.
 * @returns {admin.messaging.Messaging} The Firebase Cloud Messaging instance.
 */
export function getMessaging(): admin.messaging.Messaging {
  return admin.messaging(app);
}

/**
 * Gets the initialized Realtime Database instance.
 * @returns {admin.database.Database} The Realtime Database instance.
 */
export function getRtdb(): admin.database.Database {
  return admin.database(app);
}
