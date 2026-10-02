/**
 * @fileOverview Hardened Firebase Admin SDK initialization node.
 * Bypasses Firestore Security Rules for server-side financial operations.
 * Optimized for Railway/Vercel/Render/Studio environments using a lazy singleton pattern.
 */

import * as admin from 'firebase-admin';
import type { UpdateRequest } from 'firebase-admin/auth';
import type { Message } from 'firebase-admin/messaging';
import { getFirestore } from 'firebase-admin/firestore';
import { firestoreDatabaseId } from '@/lib/firebase/database-id';

/**
 * Lazily initializes the Firebase Admin app instance.
 * Prevents top-level crashes if environment variables are missing during build time.
 */
function getAdminApp(): any {
  try {
    if (admin.apps.length > 0) {
      return admin.apps[0]!;
    }

    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    
    let privateKey = process.env.FIREBASE_PRIVATE_KEY;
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
    // Named `eatalyft` database — `(default)` does not exist on this project.
    return getFirestore(app, firestoreDatabaseId());
}

export function getAuth() { 
    const app = getAdminApp();
    if (!app) throw new Error("[Admin SDK] Firebase Admin app not initialized");
    return admin.auth(app); 
}

export function getMessaging() { 
    const app = getAdminApp();
    if (!app) throw new Error("[Admin SDK] Firebase Admin app not initialized");
    return admin.messaging(app); 
}

export function getRtdb() { 
    const app = getAdminApp();
    if (!app) throw new Error("[Admin SDK] Firebase Admin app not initialized");
    return admin.database(app); 
}

export type { UpdateRequest, Message };
