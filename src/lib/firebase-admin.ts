/**
 * @fileOverview EataLyft — Firebase Admin SDK
 *
 * Auth operations  → Firebase Admin Auth (this file). Supabase is not used for auth.
 * Firestore admin  → Firebase Admin Firestore (this file).
 * Storage/payments → handled separately (Supabase Storage + payment-sync.ts).
 *
 * Node.js runtime only. Do NOT import from edge middleware or edge handlers.
 */

import { initializeApp, getApps, cert, SDK_VERSION, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { firestoreDatabaseId, firebaseDeploymentEnvironment, assertFirestoreDatabaseForEnvironment } from './firebase/database-id';

let _app: App | null = null;
let _db: Firestore | null = null;
let _coldStartLogged = false;

/** Project id for diagnostics only (never a secret). */
function describeProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) return process.env.FIREBASE_PROJECT_ID;
  try {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.project_id) return String(parsed.project_id);
    }
  } catch { /* not parseable — fall through */ }
  return 'adc-or-unconfigured';
}

/** Log once per instance: project, database, SDK. No secrets, no keys. */
function logColdStartOnce(): void {
  if (_coldStartLogged) return;
  _coldStartLogged = true;
  // eslint-disable-next-line no-console
  console.log(
    `[firestore] cold start project=${describeProjectId()} database=${firestoreDatabaseId()} admin-sdk=${SDK_VERSION}`
  );
}

function assertConfiguredFirebaseProjectMatchesClient(): void {
  const clientProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  let serverProjectId = process.env.FIREBASE_PROJECT_ID;
  if (!serverProjectId && process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    try {
      serverProjectId = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY).project_id;
    } catch {
      // The service-account parser below will report invalid credentials.
    }
  }
  if (serverProjectId && clientProjectId && serverProjectId !== clientProjectId) {
    throw new Error('[firebase-admin] Server and client Firebase project IDs do not match.');
  }
}

function resolveRealtimeDatabaseUrl(projectId?: string): string | undefined {
  const environment = firebaseDeploymentEnvironment(
    process.env.EATALYFT_ENVIRONMENT,
    process.env.NODE_ENV,
  );
  const productionUrl = process.env.FIREBASE_DATABASE_URL ||
    (projectId ? `https://${projectId}-default-rtdb.firebaseio.com` : undefined);
  const stagingUrl = process.env.STAGING_FIREBASE_DATABASE_URL;
  if (environment === 'staging') {
    if (!stagingUrl || stagingUrl === productionUrl) {
      throw new Error('[firebase-admin] Staging must use a separately provisioned Realtime Database instance.');
    }
    return stagingUrl;
  }
  return productionUrl;
}

export function getAdminApp(): App | null {
  assertConfiguredFirebaseProjectMatchesClient();
  const configuredProjectId = process.env.FIREBASE_PROJECT_ID;
  const databaseURL = resolveRealtimeDatabaseUrl(configuredProjectId);
  if (_app) return _app;
  const existing = getApps();
  if (existing.length > 0) { _app = existing[0]; return _app; }

  try {
    const emulatorHost =
      process.env.FIREBASE_AUTH_EMULATOR_HOST ||
      process.env.FIRESTORE_EMULATOR_HOST;
    if (emulatorHost) {
      _app = initializeApp({
        projectId: process.env.FIREBASE_PROJECT_ID || 'demo-eatalyft',
      });
      logColdStartOnce();
      return _app;
    }

    const projectId   = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    let   privateKey  = process.env.FIREBASE_PRIVATE_KEY;
    if (privateKey) {
      privateKey = privateKey.replace(/\\n/g, '\n').replace(/^"(.*)"$/, '$1').trim();
    }

    if (projectId && clientEmail && privateKey) {
      _app = initializeApp({
        credential: cert({ projectId, clientEmail, privateKey }),
        databaseURL,
      });
      logColdStartOnce();
      return _app;
    }

    const jsonKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (jsonKey) {
      const serviceAccount = JSON.parse(jsonKey);
      _app = initializeApp({
        credential: cert(serviceAccount),
        databaseURL: resolveRealtimeDatabaseUrl(serviceAccount.project_id),
      });
      logColdStartOnce();
      return _app;
    }

    console.warn('[firebase-admin] No credentials found. Firebase Firestore admin is unavailable.');
    return null;
  } catch (e: any) {
    console.error('[firebase-admin] Failed to initialize:', e.message);
    return null;
  }
}

/** Firebase Admin Auth — the sole authentication authority for this app. */
export function getAdminAuth(): Auth | null {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}

/**
 * Firebase Admin Firestore instance — the ONE server accessor.
 * Production is pinned to (default); staging must explicitly target a
 * separately provisioned named database in the same Firebase project.
 * Environment/database mismatches fail closed before any read or write.
 */
export function getAdminFirestore(): Firestore | null {
  if (_db) return _db;
  const app = getAdminApp();
  if (!app) return null;
  const dbId = firestoreDatabaseId();
  const environment = firebaseDeploymentEnvironment(
    process.env.EATALYFT_ENVIRONMENT,
    process.env.NODE_ENV,
  );
  assertFirestoreDatabaseForEnvironment(environment, dbId);
  const db = getFirestore(app, dbId);
  // Applied once, before first use (settings() throws after any operation).
  // Audit/notification writes must never fail because an optional field such as
  // `messageId` or `error` is `undefined` — Firestore drops those silently
  // instead of raising "Cannot use 'undefined' as a Firestore value".
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch (e: any) {
    console.warn('[firebase-admin] Firestore settings() skipped:', e?.message);
  }
  _db = db;
  return _db;
}

export function isAdminConfigured(): boolean {
  const hasIndividual =
    !!process.env.FIREBASE_PROJECT_ID &&
    !!process.env.FIREBASE_CLIENT_EMAIL &&
    !!process.env.FIREBASE_PRIVATE_KEY;
  return hasIndividual || !!process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
}

