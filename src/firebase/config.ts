const environment = (
  process.env.NEXT_PUBLIC_EATALYFT_ENVIRONMENT ||
  (process.env.NODE_ENV === 'production' ? 'production' : 'development')
).toLowerCase();

const productionDatabaseUrl = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || '';
const productionStorageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '';
const stagingDatabaseUrl = process.env.NEXT_PUBLIC_STAGING_FIREBASE_DATABASE_URL || '';
const stagingStorageBucket = process.env.NEXT_PUBLIC_STAGING_FIREBASE_STORAGE_BUCKET || '';

if (environment === 'staging') {
  if (!stagingDatabaseUrl || stagingDatabaseUrl === productionDatabaseUrl) {
    throw new Error('[Firebase] Staging must use a separately provisioned Realtime Database instance.');
  }
  if (!stagingStorageBucket || stagingStorageBucket === productionStorageBucket) {
    throw new Error('[Firebase] Staging must use a separately provisioned Storage bucket.');
  }
}
if (!['development', 'staging', 'production'].includes(environment)) {
  throw new Error(`[Firebase] Unsupported EataLyft environment: ${environment}`);
}

export const firebaseConfig = {
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  databaseURL: environment === 'staging' ? stagingDatabaseUrl : productionDatabaseUrl,
  storageBucket: environment === 'staging' ? stagingStorageBucket : productionStorageBucket,
};
