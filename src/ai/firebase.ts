/**
 * @fileOverview A centralized utility for initializing and accessing the Firebase Admin SDK.
 * This ensures that the SDK is initialized only once per server instance.
 */

import * as admin from 'firebase-admin';
import serviceAccount from '@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json';

// A global variable to hold the initialized Firebase app instance.
let app: admin.app.App | null = null;

/**
 * Initializes the Firebase Admin SDK if it hasn't been already.
 * It securely reads credentials from the imported service account file.
 * @returns {admin.app.App} The initialized Firebase Admin App instance.
 */
function initializeAdminApp(): admin.app.App {
  if (app) {
    return app;
  }

  try {
    app = admin.initializeApp({
      credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
    });

    console.log('Firebase Admin SDK initialized successfully.');
    return app;

  } catch (error: any) {
    console.error("Error initializing Firebase Admin SDK:", error);
    throw new Error("Failed to initialize Firebase Admin SDK. Check your service account key file.");
  }
}

/**
 * Gets the initialized Firestore database instance.
 * Ensures the app is initialized before returning the instance.
 * @returns {admin.firestore.Firestore} The Firestore database instance.
 */
export function getDb(): admin.firestore.Firestore {
  const adminApp = initializeAdminApp();
  return admin.firestore(adminApp);
}

/**
 * Gets the initialized Cloud Messaging instance.
 * Ensures the app is initialized before returning the instance.
 * @returns {admin.messaging.Messaging} The Firebase Cloud Messaging instance.
 */
export function getMessaging(): admin.messaging.Messaging {
  const adminApp = initializeAdminApp();
  return admin.messaging(adminApp);
}
