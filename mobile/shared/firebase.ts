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
import AsyncStorage from '@react-native-async-storage/async-storage';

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
export const rtdb = rtdbInstance as Database;

export default app;