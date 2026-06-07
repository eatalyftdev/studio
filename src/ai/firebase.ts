/**
 * @fileOverview Hardened Firebase Admin SDK initialization node.
 * Bypasses Firestore Security Rules for server-side financial operations.
 * Optimized for Railway/Vercel/Render/Studio environments using a lazy singleton pattern.
 */

import * as admin from 'firebase-admin';
import type { App } from 'firebase-admin/app';
import type { Auth } from 'firebase-admin/auth';
import type { Messaging } from 'firebase-admin/messaging';
import type { Database } from 'firebase-admin/database';

/**
 * Lazily initializes the Firebase Admin app instance.
 * Prevents top-level crashes if environment variables are missing during build time.
 */
function getAdminApp(): App | null {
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
export function getDb(): FirebaseFirestore.Firestore { 
    const app = getAdminApp();
    if (!app) throw new Error("[Admin SDK] Firebase Admin app not initialized");
    return admin.firestore(app); 
}

export function getAuth(): Auth { 
    const app = getAdminApp();
    if (!app) throw new Error("[Admin SDK] Firebase Admin app not initialized");
    return admin.auth(app); 
}

export function getMessaging(): Messaging { 
    const app = getAdminApp();
    if (!app) throw new Error("[Admin SDK] Firebase Admin app not initialized");
    return admin.messaging(app); 
}

export function getRtdb(): Database { 
    const app = getAdminApp();
    if (!app) throw new Error("[Admin SDK] Firebase Admin app not initialized");
    return admin.database(app); 
}
