/**
 * @fileOverview A centralized utility for initializing and accessing the Firebase Admin SDK.
 * This ensures that the SDK is initialized only once per server instance.
 */

import * as admin from 'firebase-admin';
import { App } from 'firebase-admin/app';
import serviceAccount from '@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json';

let app: App;

if (!admin.apps.length) {
  try {
    app = admin.initializeApp({
      credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
    });
    console.log('Firebase Admin SDK initialized successfully.');
  } catch (error: any) {
    console.error("Error initializing Firebase Admin SDK:", error);
    // In a serverless environment, this might still throw if another instance is initializing.
    // A secondary check can be useful, but getApp() is the standard way.
    if (!/already exists/i.test(error.message)) {
      throw new Error("Failed to initialize Firebase Admin SDK. Check your service account key file.");
    }
    app = admin.app(); // Get the already-initialized app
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
