/**
 * @fileOverview A centralized utility for initializing and accessing the Firebase Admin SDK.
 * Optimized for production with explicit environment binding and hardened credential handling.
 */

import * as admin from 'firebase-admin';

let app: admin.app.App;

// Explicit project ID for hard binding
const PRODUCTION_PROJECT_ID = "studio-5970129460-290fb";

if (!admin.apps.length) {
  try {
    let credential;
    let serviceAccountData;

    // 1. PRIMARY: Load from environment variables (Production standard)
    const fullJson = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    
    if (fullJson) {
      try {
        serviceAccountData = JSON.parse(fullJson);
        if (serviceAccountData.private_key) {
            serviceAccountData.private_key = serviceAccountData.private_key.replace(/\\n/g, '\n');
        }
        credential = admin.credential.cert(serviceAccountData);
        console.log('Firebase Admin SDK: Initialized via Environment JSON.');
      } catch (parseError) {
        // Fallback: If it's a raw PEM string
        if (fullJson.includes("BEGIN PRIVATE KEY")) {
            console.log('Firebase Admin SDK: Initialized via Raw PEM string.');
            serviceAccountData = {
                projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || PRODUCTION_PROJECT_ID,
                clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                privateKey: fullJson.replace(/\\n/g, '\n'),
            };
            credential = admin.credential.cert(serviceAccountData);
        }
      }
    }

    // 2. SECONDARY: Local manifest node (Development fallback)
    if (!credential) {
      try {
        serviceAccountData = require('@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json');
        if (serviceAccountData.private_key) {
            serviceAccountData.private_key = serviceAccountData.private_key.replace(/\\n/g, '\n');
        }
        credential = admin.credential.cert(serviceAccountData);
        console.log('Firebase Admin SDK: Initialized via local manifest.');
      } catch (fileError) {
        // Silently fail to let app use local emulators or throw later
      }
    }

    if (credential) {
        app = admin.initializeApp({
          credential,
          projectId: serviceAccountData?.project_id || serviceAccountData?.projectId || PRODUCTION_PROJECT_ID,
          databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || `https://${PRODUCTION_PROJECT_ID}-default-rtdb.firebaseio.com`
        });
        console.log('Firebase Admin SDK: Authorized successfully.');
    } else {
        throw new Error("ADMIN_AUTH_FAILED: No valid service account credentials found in environment or local storage.");
    }
    
  } catch (error: any) {
    if (!/already exists/i.test(error.message)) {
      console.error("Critical Admin SDK initialization error:", error);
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

export function getAuth(): admin.auth.Auth {
  return admin.auth(app);
}

export function getRtdb(): admin.database.Database {
  return admin.database(app);
}
