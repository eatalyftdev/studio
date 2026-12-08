/**
 * Canonical Cloud Firestore database selection.
 *
 * Production uses the project's (default) database. Staging must use a
 * separately provisioned named database in the SAME Firebase project.
 * Never let a staging build silently fall back to (default).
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
