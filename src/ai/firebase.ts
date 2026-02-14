/**
 * @fileOverview Hardened Firebase Admin SDK initialization node.
 * Bypasses Firestore Security Rules for server-side financial operations.
 * Optimized for Railway/Vercel/Render environments using a singleton pattern.
 */

import * as admin from 'firebase-admin';

function initializeAdmin(): admin.app.App {
  // Singleton Pattern: Check if an app instance already exists
  if (admin.apps.length > 0) {
    return admin.apps[0]!;
  }

  // 1. Resolve Environment Variables (Matching Railway naming convention)
  const projectId = process.env.FB_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FB_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL;
  
  /**
   * CRITICAL: Handle newline escaping automatically.
   * Environment variables often escape newlines as literal '\n' strings. 
   */
  let privateKey = process.env.FB_PRIVATE_KEY || process.env.FIREBASE_PRIVATE_KEY;
  if (privateKey) {
    privateKey = privateKey.replace(/\\n/g, '\n').replace(/^"(.*)"$/, '$1').trim();
  }

  console.log(`[Admin SDK] Credentials Check: Project=${!!projectId}, Email=${!!clientEmail}, Key=${!!privateKey}`);

  if (projectId && clientEmail && privateKey) {
    try {
      console.log(`[Admin SDK] Initializing Node for Project: ${projectId}`);
      return admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          privateKey,
        }),
        databaseURL: `https://${projectId}-default-rtdb.firebaseio.com`
      });
    } catch (err: any) {
      console.error("[Admin SDK] Initialization Error:", err.message);
    }
  }

  // Fallback: Default Credentials (if service account JSON is not explicitly mapped)
  try {
    console.warn("[Admin SDK] Falling back to Default Credentials.");
    return admin.initializeApp();
  } catch (finalError) {
    if (admin.apps.length > 0) return admin.apps[0]!;
    throw new Error("[Admin SDK] Critical Failure: No valid credentials found in environment.");
  }
}

const app = initializeAdmin();

// Singleton Instances for Backend Performance
export const adminDb = admin.firestore(app);
export const adminAuth = admin.auth(app);
export const adminMessaging = admin.messaging(app);
export const adminRtdb = admin.database(app);

export function getDb() { return adminDb; }
export function getAuth() { return adminAuth; }
export function getMessaging() { return adminMessaging; }
export function getRtdb() { return adminRtdb; }
