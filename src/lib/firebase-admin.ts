/**
 * @fileOverview EataLyft — Centralized Firebase Admin SDK initialization
 *
 * Single source of truth for the Firebase Admin app instance. Replaces the
 * `if (!getApps().length) initializeApp(...)` pattern that was duplicated
 * across many API route files.
 *
 * Node.js runtime only. Do NOT import from edge middleware or edge handlers.
 */

import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

let _app: App | null = null;

/** Initialize (idempotent) the Firebase Admin SDK. Throws if SA key missing. */
export function getAdminApp(): App {
  if (_app) return _app;
  const existing = getApps();
  if (existing.length > 0) {
    _app = existing[0];
    return _app;
  }
  const key = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!key) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_KEY environment variable is not configured. ' +
      'Required for server-side Firebase Admin operations (session cookies, etc).'
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(key);
  } catch (e) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY is not valid JSON.');
  }
  _app = initializeApp({ credential: cert(parsed as Parameters<typeof cert>[0]) });
  return _app;
}

/** Returns the Firebase Admin Auth instance. */
export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}

/** Returns the Firebase Admin Firestore instance. */
export function getAdminFirestore(): Firestore {
  return getFirestore(getAdminApp());
}

/** True when the service account is configured (does NOT initialize). */
export function isAdminConfigured(): boolean {
  return !!process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
}
