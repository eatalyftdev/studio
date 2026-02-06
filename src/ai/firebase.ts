
/**
 * @fileOverview A centralized utility for initializing and accessing the Firebase Admin SDK.
 * This ensures that the SDK is initialized only once and handles PEM key formatting issues.
 */

import * as admin from 'firebase-admin';
import { App } from 'firebase-admin/app';

let app: App;

function getSafeCredential(keyObj: any) {
    if (keyObj && keyObj.private_key) {
        // Fix for PEM formatting: literal \n needs to be converted to actual newlines
        keyObj.private_key = keyObj.private_key.replace(/\\n/g, '\n');
    }
    return admin.credential.cert(keyObj);
}

if (!admin.apps.length) {
  try {
    let credential;

    // 1. Try to load from environment variable (Best for Vercel/Production)
    if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
      try {
        const rawKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
        const formattedKey = rawKey.includes('{') ? JSON.parse(rawKey) : rawKey;
        credential = getSafeCredential(formattedKey);
      } catch (parseError) {
        console.error("Error parsing FIREBASE_SERVICE_ACCOUNT_KEY ENV:", parseError);
      }
    }

    // 2. Fallback to local file if environment variable is not set (Local Development)
    if (!credential) {
      try {
        const serviceAccount = require('@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json');
        credential = getSafeCredential(serviceAccount);
      } catch (fileError) {
        // Silently fail if local file is missing during production build evaluation
      }
    }

    app = admin.initializeApp({
      credential,
      databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || `https://${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}-default-rtdb.firebaseio.com`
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
