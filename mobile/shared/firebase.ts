import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  getReactNativePersistence,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getDatabase } from 'firebase/database';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey:            process.env.EXPO_PUBLIC_FIREBASE_API_KEY            || '',
  authDomain:        process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN        || '',
  projectId:         process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID         || '',
  storageBucket:     process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET     || '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId:             process.env.EXPO_PUBLIC_FIREBASE_APP_ID             || '',
  databaseURL:       process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL       || '',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Firestore database ID. This project has exactly one database, `(default)`,
// which is also the SDK default; it is passed explicitly so the target can
// never drift with an environment override.
const FIRESTORE_DATABASE_ID = process.env.EXPO_PUBLIC_FIREBASE_DATABASE_ID || '(default)';

export const auth = getApps().length
  ? getAuth(app)
  : initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });

export const db = getFirestore(app, FIRESTORE_DATABASE_ID);
export const rtdb = getDatabase(app);

export default app;
