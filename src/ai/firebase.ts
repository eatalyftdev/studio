/**
 * @fileOverview A centralized utility for initializing and accessing the Firebase Admin SDK.
 * Hardened for production with automatic project ID discovery from credentials.
 */

import * as admin from 'firebase-admin';

function initializeAdmin(): admin.app.App {
  // If an app is already initialized, reuse it to prevent "already exists" errors.
  if (admin.apps.length > 0) {
    return admin.apps[0]!;
  }

  const saEnv = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  
  if (saEnv) {
    try {
      // 1. PRIMARY: JSON string handling
      const sa = JSON.parse(saEnv);
      if (sa.private_key) {
        sa.private_key = sa.private_key.replace(/\\n/g, '\n');
      }
      
      // We do not explicitly pass projectId here to allow the SDK 
      // to use the project_id defined inside the credential JSON.
      return admin.initializeApp({
        credential: admin.credential.cert(sa),
        databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || `https://${sa.project_id || sa.projectId}-default-rtdb.firebaseio.com`
      });
    } catch (parseError) {
      // 2. SECONDARY: Raw PEM handling
      if (saEnv.includes("BEGIN PRIVATE KEY")) {
        return admin.initializeApp({
          credential: admin.credential.cert({
            projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: saEnv.replace(/\\n/g, '\n'),
          }),
          databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL
        });
      }
    }
  }

  // 3. TERTIARY: Development Fallback (Studio Local Manifest)
  try {
    // Attempt to load from the localized studio manifest
    const sa = require('@/locales/studio-5970129460-290fb-firebase-adminsdk-fbsvc-39faa7e215.json');
    if (sa.private_key) {
        sa.private_key = sa.private_key.replace(/\\n/g, '\n');
    }
    return admin.initializeApp({
      credential: admin.credential.cert(sa),
      databaseURL: `https://${sa.project_id}-default-rtdb.firebaseio.com`
    });
  } catch (err) {
    // 4. FINAL FALLBACK: Application Default Credentials (ADC)
    try {
        return admin.initializeApp();
    } catch (finalError) {
        // If everything fails, return the first app or throw
        if (admin.apps.length > 0) return admin.apps[0]!;
        throw finalError;
    }
  }
}

// Global initialization instance
const app = initializeAdmin();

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
