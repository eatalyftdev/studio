/**
 * @fileOverview Hardened Firebase Admin SDK initialization node.
 * Bypasses Firestore Security Rules for server-side financial operations.
 * Optimized for Vercel/Render serverless environments using a singleton pattern.
 */

import * as admin from 'firebase-admin';

function initializeAdmin(): admin.app.App {
  // Singleton Pattern: Check if an app instance already exists
  if (admin.apps.length > 0) {
    return admin.apps[0]!;
  }

  // 1. Resolve Environment Variables
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  
  /**
   * CRITICAL: Handle Vercel/Render newline escaping automatically.
   * Vercel often escapes newlines as literal '\n' strings. 
   * We also strip surrounding quotes in case of accidental pasting.
   */
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (privateKey) {
    privateKey = privateKey.replace(/\\n/g, '\n').replace(/^"(.*)"$/, '$1').trim();
  }

  console.log(`[Admin SDK] Credentials Check: Project=${!!projectId}, Email=${!!clientEmail}, Key=${!!privateKey}`);

  if (projectId && clientEmail && privateKey) {
    // High-fidelity validation: Check for PEM headers
    if (!privateKey.includes("BEGIN PRIVATE KEY")) {
        console.error("[Admin SDK] INVALID_KEY_FORMAT: The private key does not appear to be a valid PEM string.");
    } else {
        console.log(`[Admin SDK] Key Signature: ${privateKey.substring(0, 25)}...`);
    }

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

  // Fallback: Standard Service Account JSON (if provided as a single string)
  const saEnv = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (saEnv) {
    try {
      const sa = JSON.parse(saEnv);
      if (sa.private_key) {
        sa.private_key = sa.private_key.replace(/\\n/g, '\n');
      }
      console.log("[Admin SDK] Initializing via Service Account JSON");
      return admin.initializeApp({
        credential: admin.credential.cert(sa),
        databaseURL: `https://${sa.project_id || sa.projectId}-default-rtdb.firebaseio.com`
      });
    } catch (parseError) {
      console.error("[Admin SDK] JSON Parse Init Failed");
    }
  }

  // Final Safeguard: Only use ADC if we are NOT in production, or if all else fails
  try {
    console.warn("[Admin SDK] Falling back to Default Credentials - This may fail in Vercel Production.");
    return admin.initializeApp();
  } catch (finalError) {
    if (admin.apps.length > 0) return admin.apps[0]!;
    throw new Error("[Admin SDK] Critical Failure: No valid credentials found in environment.");
  }
}

const app = initializeAdmin();

// Singleton Instances for Serverless Performance
export const adminDb = admin.firestore(app);
export const adminAuth = admin.auth(app);
export const adminMessaging = admin.messaging(app);
export const adminRtdb = admin.database(app);

export function getDb() { return adminDb; }
export function getAuth() { return adminAuth; }
export function getMessaging() { return adminMessaging; }
export function getRtdb() { return adminRtdb; }
