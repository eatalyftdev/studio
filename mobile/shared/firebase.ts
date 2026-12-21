import { Platform } from 'react-native';
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  browserLocalPersistence,
  // @ts-expect-error getReactNativePersistence is exported in the RN bundle of firebase/auth
  getReactNativePersistence,
  type Auth,
} from 'firebase/auth';
import { getFirestore, initializeFirestore, type Firestore } from 'firebase/firestore';
import { getDatabase, type Database } from 'firebase/database';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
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
  apiKey:            process.env.EXPO_PUBLIC_FIREBASE_API_KEY            || '',
  authDomain:        process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN        || '',
  projectId:         process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID         || '',
  storageBucket:     process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET     || '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId:             process.env.EXPO_PUBLIC_FIREBASE_APP_ID             || '',
  ...(process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL
    ? { databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL }
    : {}),
};

const alreadyInitialized = getApps().length > 0;
const app = alreadyInitialized ? getApp() : initializeApp(firebaseConfig);

const rawDbId = (process.env.EXPO_PUBLIC_FIREBASE_DATABASE_ID || '').trim();
const useNamedDb = rawDbId && rawDbId !== '(default)';

let authInstance: Auth;
if (!alreadyInitialized) {
  try {
    authInstance = initializeAuth(app, {
      persistence:
        Platform.OS === 'web'
          ? browserLocalPersistence
          : getReactNativePersistence(AsyncStorage),
    });
  } catch {
    authInstance = getAuth(app);
  }
} else {
  authInstance = getAuth(app);
}

let firestoreInstance: Firestore;
try {
  firestoreInstance = useNamedDb
    ? initializeFirestore(app, { experimentalForceLongPolling: true }, rawDbId)
    : initializeFirestore(app, { experimentalForceLongPolling: true });
} catch {
  firestoreInstance = useNamedDb ? getFirestore(app, rawDbId) : getFirestore(app);
}

export const auth: Auth = authInstance;
export const db: Firestore = firestoreInstance;

let rtdbInstance: Database | null = null;
if (firebaseConfig.databaseURL) {
  try {
    rtdbInstance = getDatabase(app);
  } catch {
    rtdbInstance = null;
  }
}
export const rtdb: Database | null = rtdbInstance;

let storageInstance: FirebaseStorage | null = null;
if (firebaseConfig.storageBucket) {
  try {
    storageInstance = getStorage(app);
  } catch {
    storageInstance = null;
  }
}
export const storage: FirebaseStorage | null = storageInstance;

export default app;