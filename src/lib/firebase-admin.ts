/**
 * @fileOverview EataLyft — Centralized Firebase Admin SDK initialization
 *
 * Supports three credential formats (in priority order):
 *  1. Individual env vars: FB_PROJECT_ID + FB_CLIENT_EMAIL + FB_PRIVATE_KEY
 *  2. JSON blob: FIREBASE_SERVICE_ACCOUNT_KEY
 *  3. Application Default Credentials (Google Cloud / CI environments)
 *
 * Node.js runtime only. Do NOT import from edge middleware or edge handlers.
 */

import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

let _app: App | null = null;

/** Initialize (idempotent) the Firebase Admin SDK. Returns null if not configured. */
export function getAdminApp(): App | null {
  if (_app) return _app;
  const existing = getApps();
  if (existing.length > 0) {
    _app = existing[0];
    return _app;
  }

  try {
    const projectId =
      process.env.FB_PROJECT_ID ||
      process.env.FIREBASE_PROJECT_ID ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    const clientEmail =
      process.env.FB_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL;
    let privateKey =
      process.env.FB_PRIVATE_KEY || process.env.FIREBASE_PRIVATE_KEY;

    if (privateKey) {
      privateKey = privateKey
        .replace(/\\n/g, '\n')
        .replace(/^"(.*)"$/, '$1')
        .trim();
    }

    if (projectId && clientEmail && privateKey) {
      _app = initializeApp({
        credential: cert({ projectId, clientEmail, privateKey }),
        databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ||
          `https://${projectId}-default-rtdb.firebaseio.com`,
      });
      return _app;
    }

    const jsonKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (jsonKey) {
      const parsed = JSON.parse(jsonKey);
      _app = initializeApp({ credential: cert(parsed) });
      return _app;
    }

    console.warn(
      '[firebase-admin] No credentials found. ' +
      'Set FB_PROJECT_ID + FB_CLIENT_EMAIL + FB_PRIVATE_KEY, or FIREBASE_SERVICE_ACCOUNT_KEY.'
    );
    return null;
  } catch (e: any) {
    console.error('[firebase-admin] Failed to initialize:', e.message);
    return null;
  }
}

/** Returns the Firebase Admin Auth instance, or null if not configured. */
export function getAdminAuth(): Auth | null {
  const app = getAdminApp();
  if (!app) return null;
  return getAuth(app);
}

/** Returns the Firebase Admin Firestore instance, or null if not configured. */
export function getAdminFirestore(): Firestore | null {
  const app = getAdminApp();
  if (!app) return null;
  return getFirestore(app);
}

/** True when the Firebase Admin SDK can be initialized. */
export function isAdminConfigured(): boolean {
  const hasIndividual =
    !!(process.env.FB_PROJECT_ID || process.env.FIREBASE_PROJECT_ID) &&
    !!(process.env.FB_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL) &&
    !!(process.env.FB_PRIVATE_KEY || process.env.FIREBASE_PRIVATE_KEY);
  const hasJsonBlob = !!process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  return hasIndividual || hasJsonBlob;
}
