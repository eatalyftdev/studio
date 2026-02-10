/**
 * @fileOverview Hardened Firebase Admin SDK initialization node.
 * Bypasses Firestore Security Rules for server-side financial operations.
 */

import * as admin from 'firebase-admin';

function initializeAdmin(): admin.app.App {
  if (admin.apps.length > 0) {
    return admin.apps[0]!;
  }

  // Production Priority: Individual Environment Variables (Vercel/Render)
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (projectId && clientEmail && privateKey) {
    try {
      return admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          privateKey: privateKey.replace(/\\n/g, '\n'),
        }),
        databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || `https://${projectId}-default-rtdb.firebaseio.com`
      });
    } catch (err) {
      console.error("Admin SDK: Individual Env Init Failed", err);
    }
  }

  // Fallback: Standard Service Account JSON
  const saEnv = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (saEnv) {
    try {
      const sa = JSON.parse(saEnv);
      if (sa.private_key) {
        sa.private_key = sa.private_key.replace(/\\n/g, '\n');
      }
      return admin.initializeApp({
        credential: admin.credential.cert(sa),
        databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || `https://${sa.project_id || sa.projectId}-default-rtdb.firebaseio.com`
      });
    } catch (parseError) {
      console.error("Admin SDK: JSON Parse Init Failed");
    }
  }

  // Development Fallback: ADC
  try {
    return admin.initializeApp();
  } catch (finalError) {
    if (admin.apps.length > 0) return admin.apps[0]!;
    throw finalError;
  }
}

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
