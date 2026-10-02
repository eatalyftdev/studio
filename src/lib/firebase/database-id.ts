/**
 * @fileOverview Canonical Cloud Firestore database identifier.
 *
 * This project does NOT use the `(default)` database. The live database is a
 * named Firestore Native instance:
 *
 *   projects/eatalyft237/databases/eatalyft   (ENTERPRISE, europe-west4)
 *
 * Every SDK entry point (admin + client) MUST pass this ID explicitly.
 * Omitting it makes the SDK silently target `(default)`, which does not exist
 * on this project — reads/writes fail with NOT_FOUND rather than a clear error.
 *
 * Server-only. Browser/mobile builds read the public env var directly
 * (NEXT_PUBLIC_FIREBASE_DATABASE_ID / EXPO_PUBLIC_FIREBASE_DATABASE_ID)
 * because they cannot import from the Next.js server bundle.
 */

/** Name of the Firestore database on this project. */
export const FIRESTORE_DATABASE_ID = 'eatalyft';

/**
 * Resolved database ID for server-side SDKs.
 * Env override exists only for parity with multi-env setups; the default is the
 * real deployed database name.
 */
export function firestoreDatabaseId(): string {
  const fromEnv = process.env.FIREBASE_DATABASE_ID?.trim();
  return fromEnv || FIRESTORE_DATABASE_ID;
}