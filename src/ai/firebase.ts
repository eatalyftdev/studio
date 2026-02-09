/**
 * @fileOverview A centralized utility for initializing and accessing the Firebase Admin SDK.
 * This ensures that the SDK is initialized only once and handles PEM key formatting issues
 * common in serverless environments like Vercel.
 */

import * as admin from 'firebase-admin';
import { App } from 'firebase-admin/app';

let app: admin.app.App;

if (!admin.apps.length) {
  try {
    let credential;

    // 1. Try to load from environment variable (Best for Vercel/Production)
    // We look for a FULL JSON string first as it's the most reliable "Full Node" pattern
    const fullJson = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    
    if (fullJson) {
      try {
        // Attempt to parse the full JSON structure
        const serviceAccount = JSON.parse(fullJson);
        
        // Critical: Vercel often escapes the backslash in \n. 
        // We sanitize the private key to ensure it is a valid PEM format.
        if (serviceAccount.private_key) {
            serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
        }
        
        credential = admin.credential.cert(serviceAccount);
        console.log('Firebase Admin SDK: Initializing via Environment JSON node.');
      } catch (parseError) {
        // Fallback: If it's not JSON, check if it's a raw PEM string
        if (fullJson.includes("BEGIN PRIVATE KEY")) {
            console.log('Firebase Admin SDK: Initializing via Raw PEM string.');
            credential = admin.credential.cert({
                projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "studio-5970129460-290fb",
                clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                privateKey: fullJson.replace(/\\n/g, '\n'),
            });
        } else {
            console.error("Firebase Admin SDK: Error parsing service account credentials:", parseError);
        }
      }
    }

    // 2. Fallback to local file if environment variable is not set (Local Development only)
    if (!credential) {
      try {
        const serviceAccount = require('@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json');
        if (serviceAccount.private_key) {
            serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
        }
        credential = admin.credential.cert(serviceAccount);
        console.log('Firebase Admin SDK: Initializing via local manifest node.');
      } catch (fileError) {
        // Silently fail if local file is missing during production build evaluation
      }
    }

    if (credential) {
        app = admin.initializeApp({
          credential,
          databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || `https://studio-5970129460-290fb-default-rtdb.firebaseio.com`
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
