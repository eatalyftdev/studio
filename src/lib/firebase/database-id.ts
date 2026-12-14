/**
 * Canonical Cloud Firestore database selection.
 *
 * This project does NOT use a custom-named database. The live database is:
 *
 *   projects/eatalyft-d0038/databases/(default)   (STANDARD)
 *
 * Verified via `firebase firestore:databases:list --project
 * eatalyft-d0038`, which reports exactly one database. The `eatalyft`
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

export const FIRESTORE_DATABASE_ID = '(default)';

export type FirebaseDeploymentEnvironment = 'development' | 'staging' | 'production';

/** Resolve the database id for server-side SDKs. */
export function firestoreDatabaseId(): string {
  const fromEnv = process.env.FIREBASE_DATABASE_ID?.trim();
  return fromEnv || FIRESTORE_DATABASE_ID;
}

/** Fail closed when a deployment points at the wrong environment database. */
export function assertFirestoreDatabaseForEnvironment(
  environment: FirebaseDeploymentEnvironment,
  databaseId: string,
): void {
  if (environment === 'production' && databaseId !== FIRESTORE_DATABASE_ID) {
    throw new Error(
      `[firestore] Production must use "${FIRESTORE_DATABASE_ID}", received "${databaseId}".`,
    );
  }
  if (environment === 'staging' && (!databaseId || databaseId === FIRESTORE_DATABASE_ID)) {
    throw new Error(
      '[firestore] Staging must use a separately provisioned named database; refusing to use production (default).',
    );
  }
}

/** Deployment environment is explicit in staging/production and inferred locally. */
export function firebaseDeploymentEnvironment(
  explicit?: string,
  nodeEnv?: string,
): FirebaseDeploymentEnvironment {
  const value = (explicit || (nodeEnv === 'production' ? 'production' : 'development')).toLowerCase();
  if (value !== 'development' && value !== 'staging' && value !== 'production') {
    throw new Error(`[firestore] Unsupported EATALYFT_ENVIRONMENT "${value}".`);
  }
  return value;
}
