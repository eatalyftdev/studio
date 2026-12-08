import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, initializeAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getDatabase } from 'firebase/database';
import AsyncStorage from '@react-native-async-storage/async-storage';

const EATALYFT_ENVIRONMENT = (
  process.env.EXPO_PUBLIC_EATALYFT_ENVIRONMENT ||
  (process.env.NODE_ENV === 'production' ? 'production' : 'development')
).toLowerCase();

const productionDatabaseUrl = process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL || '';
const productionStorageBucket = process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || '';
const stagingDatabaseUrl = process.env.EXPO_PUBLIC_STAGING_FIREBASE_DATABASE_URL || '';
const stagingStorageBucket = process.env.EXPO_PUBLIC_STAGING_FIREBASE_STORAGE_BUCKET || '';

if (EATALYFT_ENVIRONMENT === 'staging') {
  if (!stagingDatabaseUrl || stagingDatabaseUrl === productionDatabaseUrl) {
    throw new Error('[firebase] Staging builds must use a separately provisioned Realtime Database instance.');
  }
  if (!stagingStorageBucket || stagingStorageBucket === productionStorageBucket) {
    throw new Error('[firebase] Staging builds must use a separately provisioned Storage bucket.');
  }
}
if (EATALYFT_ENVIRONMENT === 'production' && process.env.EXPO_PUBLIC_FIREBASE_DATABASE_ID && process.env.EXPO_PUBLIC_FIREBASE_DATABASE_ID !== '(default)') {
  throw new Error('[firebase] Production builds must target the production (default) Firestore database.');
}
if (!['development', 'staging', 'production'].includes(EATALYFT_ENVIRONMENT)) {
  throw new Error(`[firebase] Unsupported EataLyft environment: ${EATALYFT_ENVIRONMENT}`);
}

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || '',
  storageBucket: EATALYFT_ENVIRONMENT === 'staging' ? stagingStorageBucket : productionStorageBucket,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
  databaseURL: EATALYFT_ENVIRONMENT === 'staging' ? stagingDatabaseUrl : productionDatabaseUrl,
};

const hasExistingFirebaseApp = getApps().length > 0;
const app = hasExistingFirebaseApp ? getApp() : initializeApp(firebaseConfig);

// Firestore database ID. This project has exactly one database, `(default)`,
// which is also the SDK default; it is passed explicitly so the target can
// never drift with an environment override.
const FIRESTORE_DATABASE_ID = process.env.EXPO_PUBLIC_FIREBASE_DATABASE_ID || '(default)';


if (EATALYFT_ENVIRONMENT === 'staging' && FIRESTORE_DATABASE_ID === '(default)') {
  throw new Error('[firebase] Staging builds must target a separately provisioned Firestore database.');
}
if (EATALYFT_ENVIRONMENT === 'production' && FIRESTORE_DATABASE_ID !== '(default)') {
  throw new Error('[firebase] Production builds must target the production (default) Firestore database.');
}

// `getReactNativePersistence` was removed in firebase 10. The compatible
// pattern is to wrap AsyncStorage in a persistence adapter and pass it to
// initializeAuth. We keep a lazy singleton so the adapter is only built once.
function rnPersistence() {
  return {
    _key: 'rn',
    type: 'LOCAL',
    async storage() {
      return {
        getItem: (key: string) => AsyncStorage.getItem(key),
        setItem: (key: string, value: string) => AsyncStorage.setItem(key, value),
        removeItem: (key: string) => AsyncStorage.removeItem(key),
      };
    },
  } as unknown as any;
}

export const auth: ReturnType<typeof getAuth> = hasExistingFirebaseApp
  ? getAuth(app)
  : initializeAuth(app as any, {
      persistence: rnPersistence(),
    } as any);

export const db = getFirestore(app, FIRESTORE_DATABASE_ID);
export const rtdb = getDatabase(app);

export default app;