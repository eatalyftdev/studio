
/**
 * @fileOverview A centralized utility for initializing and accessing the Firebase Admin SDK.
 * This ensures that the SDK is initialized only once and handles PEM key formatting issues.
 */

import * as admin from 'firebase-admin';
import { App } from 'firebase-admin/app';

let app: App;

if (!admin.apps.length) {
  try {
    let credential;

    // 1. Try to load from environment variable (Best for Vercel/Production)
    // We look for a FULL JSON string first as it's most reliable
    const fullJson = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    
    if (fullJson) {
      try {
        const serviceAccount = JSON.parse(fullJson);
        if (serviceAccount.private_key) {
            // Fix for PEM formatting: literal \n needs to be converted to actual newlines
            serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
        }
        credential = admin.credential.cert(serviceAccount);
      } catch (parseError) {
        // If it's not JSON, check if it's a raw PEM string
        if (fullJson.includes("BEGIN PRIVATE KEY")) {
            credential = admin.credential.cert({
                projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "studio-5970129460-290fb",
                clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                privateKey: fullJson.replace(/\\n/g, '\n'),
            });
        } else {
            console.error("Error parsing FIREBASE_SERVICE_ACCOUNT ENV:", parseError);
        }
      }
    }

    // 2. Fallback to local file if environment variable is not set (Local Development)
    if (!credential) {
      try {
        const serviceAccount = require('@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json');
        if (serviceAccount.private_key) {
            serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
        }
        credential = admin.credential.cert(serviceAccount);
      } catch (fileError) {
        // Silently fail if local file is missing during production build evaluation
      }
    }

    app = admin.initializeApp({
      credential,
      databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || `https://studio-5970129460-290fb-default-rtdb.firebaseio.com`
    });
    
    console.log('Firebase Admin SDK initialized successfully.');
  } catch (error: any) {
    if (!/already exists/i.test(error.message)) {
      console.error("Critical Admin SDK init error:", error);
    }
    app = admin.app();
  }
} else {
  app = admin.app();
}

export function getDb(): admin.firestore.Firestore {
  return admin.firestore(app);
}

export function getMessaging(): admin.messaging.Messaging {
  return admin.messaging(app);
}

export function getRtdb(): admin.database.Database {
  return admin.database(app);
}
