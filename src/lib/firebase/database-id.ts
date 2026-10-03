/**
 * @fileOverview Canonical Cloud Firestore database identifier.
 *
 * This project does NOT use a custom-named database. The live database is:
 *
 *   projects/studio-5970129460-290fb/databases/(default)   (STANDARD)
 *
 * Verified via `firebase firestore:databases:list --project
 * studio-5970129460-290fb`, which reports exactly one database. The `eatalyft`
 * database named in earlier revisions of this file lives in a DIFFERENT project
 * (`eatalyft237`) and does not exist here — targeting it made every read and
 * write fail with NOT_FOUND while surfacing as "empty data".
 *
 * Every SDK entry point (admin + client) passes this ID explicitly so the
 * target is never inferred.
 *
 * Server-only. Browser/mobile builds read the public env var directly
 * (NEXT_PUBLIC_FIREBASE_DATABASE_ID / EXPO_PUBLIC_FIREBASE_DATABASE_ID)
 * because they cannot import from the Next.js server bundle.
 */

/** Name of the Firestore database on this project. */
export const FIRESTORE_DATABASE_ID = '(default)';

/**
 * Resolved database ID for server-side SDKs.
 * Env override exists only for parity with multi-env setups; the default is the
 * real deployed database name.
 */
export function firestoreDatabaseId(): string {
  const fromEnv = process.env.FIREBASE_DATABASE_ID?.trim();
  return fromEnv || FIRESTORE_DATABASE_ID;
}