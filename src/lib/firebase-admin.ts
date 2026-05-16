/**
 * @fileOverview EataLyft — Firebase Admin SDK (legacy Firestore) + Supabase Admin
 *
 * Auth operations → use Supabase admin (`supabaseAdmin` from @/lib/supabase/admin).
 * Firestore admin → still uses Firebase Admin SDK (for collections not yet in Supabase).
 *
 * Node.js runtime only. Do NOT import from edge middleware or edge handlers.
 */

import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

let _app: App | null = null;

export function getAdminApp(): App | null {
  if (_app) return _app;
  const existing = getApps();
  if (existing.length > 0) { _app = existing[0]; return _app; }

  try {
    const projectId   = process.env.FB_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FB_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL;
    let   privateKey  = process.env.FB_PRIVATE_KEY  || process.env.FIREBASE_PRIVATE_KEY;
    if (privateKey) {
      privateKey = privateKey.replace(/\\n/g, '\n').replace(/^"(.*)"$/, '$1').trim();
    }

    if (projectId && clientEmail && privateKey) {
      _app = initializeApp({
        credential: cert({ projectId, clientEmail, privateKey }),
        databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || `https://${projectId}-default-rtdb.firebaseio.com`,
      });
      return _app;
    }

    const jsonKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (jsonKey) {
      _app = initializeApp({ credential: cert(JSON.parse(jsonKey)) });
      return _app;
    }

    console.warn('[firebase-admin] No credentials found. Firebase Firestore admin is unavailable.');
    return null;
  } catch (e: any) {
    console.error('[firebase-admin] Failed to initialize:', e.message);
    return null;
  }
}

/** Firebase Admin Auth instance (legacy — prefer supabaseAdmin.auth.admin for new code). */
export function getAdminAuth(): Auth | null {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}

/** Firebase Admin Firestore instance — for Firestore collections not yet migrated to Supabase. */
export function getAdminFirestore(): Firestore | null {
  const app = getAdminApp();
  return app ? getFirestore(app) : null;
}

export function isAdminConfigured(): boolean {
  const hasIndividual =
    !!(process.env.FB_PROJECT_ID || process.env.FIREBASE_PROJECT_ID) &&
    !!(process.env.FB_CLIENT_EMAIL || process.env.FIREBASE_CLIENT_EMAIL) &&
    !!(process.env.FB_PRIVATE_KEY  || process.env.FIREBASE_PRIVATE_KEY);
  return hasIndividual || !!process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
}

// ─── Supabase Admin re-export for convenience ─────────────────────────────────
export { supabaseAdmin } from '@/lib/supabase/admin';
