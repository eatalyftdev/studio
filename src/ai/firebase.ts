/**
 * @fileOverview A centralized utility for initializing and accessing the Firebase Admin SDK.
 * This ensures that the SDK is initialized only once and handles PEM key formatting issues
 * common in serverless environments like Vercel.
 */

import * as admin from 'firebase-admin';

let app: admin.app.App;

if (!admin.apps.length) {
  try {
    let credential;
    let serviceAccountData;

    // 1. Try to load from environment variable (Best for Vercel/Production)
    const fullJson = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    
    if (fullJson) {
      try {
        serviceAccountData = JSON.parse(fullJson);
        if (serviceAccountData.private_key) {
            serviceAccountData.private_key = serviceAccountData.private_key.replace(/\\n/g, '\n');
        }
        credential = admin.credential.cert(serviceAccountData);
        console.log('Firebase Admin SDK: Initializing via Environment JSON node.');
      } catch (parseError) {
        if (fullJson.includes("BEGIN PRIVATE KEY")) {
            console.log('Firebase Admin SDK: Initializing via Raw PEM string.');
            serviceAccountData = {
                projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "studio-5970129460-290fb",
                clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                privateKey: fullJson.replace(/\\n/g, '\n'),
            };
            credential = admin.credential.cert(serviceAccountData);
        }
      }
    }

    // 2. Fallback to local file if environment variable is not set (Local Development only)
    if (!credential) {
      try {
        serviceAccountData = require('@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json');
        if (serviceAccountData.private_key) {
            serviceAccountData.private_key = serviceAccountData.private_key.replace(/\\n/g, '\n');
        }
        credential = admin.credential.cert(serviceAccountData);
        console.log('Firebase Admin SDK: Initializing via local manifest node.');
      } catch (fileError) {
        // Silently fail if local file is missing
      }
    }

    if (credential) {
        app = admin.initializeApp({
          credential,
          // Hardening: Explicitly bind the project ID from the credential node
          projectId: serviceAccountData?.project_id || serviceAccountData?.projectId || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || `https://${serviceAccountData?.project_id || "studio-5970129460-290fb"}-default-rtdb.firebaseio.com`
        });
        console.log('Firebase Admin SDK initialized successfully.');
    } else {
        throw new Error("No valid Firebase Admin credentials found.");
    }
    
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

export function getAuth(): admin.auth.Auth {
  return admin.auth(app);
}

export function getRtdb(): admin.database.Database {
  return admin.database(app);
}
