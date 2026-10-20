import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'
import { getMessaging, isSupported } from 'firebase/messaging'
import { FIRESTORE_DATABASE_ID } from './database-id'

const firebaseConfig = {
  apiKey:            process.env.NEXT_PUBLIC_FIREBASE_API_KEY!,
  authDomain:        process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!,
  projectId:         process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
  storageBucket:     process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET!,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID!,
  appId:             process.env.NEXT_PUBLIC_FIREBASE_APP_ID!,
  measurementId:     process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
  databaseURL:       process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig)

export const firebaseAuth: ReturnType<typeof getAuth> = (() => {
  try { return getAuth(app) } catch { return null as any }
})()

export const firestore: ReturnType<typeof getFirestore> = (() => {
  try { return getFirestore(app, FIRESTORE_DATABASE_ID) } catch { return null as any }
})()

if (
  typeof window !== 'undefined' &&
  process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === 'true'
) {
  const authHost = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099'
  const firestoreHost = process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'
  try {
    connectAuthEmulator(firebaseAuth, `http://${authHost}`, { disableWarnings: true })
    const [host, port] = firestoreHost.split(':')
    connectFirestoreEmulator(firestore, host, Number(port))
  } catch {
    /* already connected during Fast Refresh */
  }
}

let _storage: ReturnType<typeof getStorage> | null = null
export function getFirebaseStorage() {
  if (!_storage) {
    try { _storage = getStorage(app) } catch { _storage = null }
  }
  return _storage
}
export const firebaseStorage = typeof window !== 'undefined' ? (() => {
  try { return getStorage(app) } catch { return null }
})() : null

export async function getFirebaseMessaging() {
  if (typeof window === 'undefined') return null
  const supported = await isSupported()
  if (!supported) return null
  return getMessaging(app)
}

export default app
