
/**
 * @fileOverview Hardened Firebase Admin SDK initialization node.
 * Bypasses Firestore Security Rules for server-side financial operations.
 * Optimized for Railway/Vercel/Render/Studio environments using a lazy singleton pattern.
 */

import * as admin from 'firebase-admin';

/**
 * Lazily initializes the Firebase Admin app instance.
 * Prevents top-level crashes if environment variables are missing during build time.
 */
function getAdminApp(): admin.app.App | null {
  try {
    if (admin.apps.length > 0) {
      return admin.apps[0]!;
    }

    const projectId = process.env.FB_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FB_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL;
    
    let privateKey = process.env.FB_PRIVATE_KEY || process.env.FIREBASE_PRIVATE_KEY;
    if (privateKey) {
      privateKey = privateKey.replace(/\\n/g, '\n').replace(/^"(.*)"$/, '$1').trim();
    }

    // 1. Primary Sync: Credential-based initialization
    if (projectId && clientEmail && privateKey) {
      try {
        return admin.initializeApp({
          credential: admin.credential.cert({
            projectId,
            clientEmail,
            privateKey,
          }),
          databaseURL: `https://${projectId}-default-rtdb.firebaseio.com`
        });
      } catch (err: any) {
        console.warn("[Admin SDK] Local credentials failed, attempting default config...");
      }
    }

    // 2. Secondary Sync: Attempt zero-config initialization (Google Cloud / App Hosting)
    try {
        return admin.initializeApp();
    } catch (e) {
        console.warn("[Admin SDK] Zero-config failed. Node registry operating in client-fallback mode.");
        return null;
    }
  } catch (error) {
    console.error("[Admin SDK] Fatal Initialization failure. Node registry offline.");
    return null;
  }
}

// Singleton Instance Getters with internal safety catch
export function getDb(): FirebaseFirestore.Firestore | null { 
    try {
        const app = getAdminApp();
        return app ? admin.firestore(app) : null; 
    } catch { return null; }
}

export function getAuth(): admin.auth.Auth | null { 
    try {
        const app = getAdminApp();
        return app ? admin.auth(app) : null; 
    } catch { return null; }
}

export function getMessaging(): admin.messaging.Messaging | null { 
    try {
        const app = getAdminApp();
        return app ? admin.messaging(app) : null; 
    } catch { return null; }
}

export function getRtdb(): admin.database.Database | null { 
    try {
        const app = getAdminApp();
        return app ? admin.database(app) : null; 
    } catch { return null; }
}
