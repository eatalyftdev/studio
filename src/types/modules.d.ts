declare module 'lucide-react';

declare module 'firebase/app';
declare module 'firebase/auth';
declare module 'firebase/firestore';
declare module 'firebase/storage';
declare module 'firebase/messaging';
declare module 'firebase/database';
declare module 'firebase/analytics';
declare module 'firebase/functions';
declare module 'firebase/remote-config';
declare module 'firebase/performance';

declare module 'date-fns';

declare module 'firebase-admin' {
  export * from 'firebase-admin/app'
  export const apps: unknown[]
  export function initializeApp(options?: unknown, name?: string): unknown
  export const credential: {
    cert(serviceAccount: unknown): unknown
    applicationDefault(): unknown
  }
  namespace app {
    interface App {
      name: string
      options: unknown
      delete(): Promise<void>
    }
  }
  namespace auth {
    interface UserRecord {
      uid: string
      email?: string
      displayName?: string
      phoneNumber?: string
      photoURL?: string
      disabled: boolean
      customClaims?: Record<string, unknown>
      metadata: { creationTime?: string; lastSignInTime?: string }
    }
    interface DecodedIdToken {
      uid: string
      email?: string
      role?: string
      [key: string]: unknown
    }
  }
  namespace messaging {
    interface Message { [key: string]: unknown }
    interface MulticastMessage { [key: string]: unknown }
    interface BatchResponse { successCount: number; failureCount: number; responses: unknown[] }
  }
  namespace database {
    interface Reference { [key: string]: unknown }
  }
  namespace firestore {
    type Timestamp = import('firebase-admin/firestore').Timestamp
    type Transaction = import('firebase-admin/firestore').Transaction
    type DocumentSnapshot = import('firebase-admin/firestore').DocumentSnapshot
    type QuerySnapshot = import('firebase-admin/firestore').QuerySnapshot
    type Query = import('firebase-admin/firestore').Query
    type DocumentReference = import('firebase-admin/firestore').DocumentReference
    type CollectionReference = import('firebase-admin/firestore').CollectionReference
    type FieldPath = import('firebase-admin/firestore').FieldPath
    type FieldValue = import('firebase-admin/firestore').FieldValue
    type GeoPoint = import('firebase-admin/firestore').GeoPoint
    type DocumentData = import('firebase-admin/firestore').DocumentData
    type WriteBatch = import('firebase-admin/firestore').WriteBatch
  }
  export function auth(app?: unknown): {
    getUser(uid: string): Promise<auth.UserRecord>
    getUserByEmail(email: string): Promise<auth.UserRecord>
    listUsers(maxResults?: number, pageToken?: string): Promise<{ users: auth.UserRecord[]; pageToken?: string }>
    setCustomUserClaims(uid: string, claims: Record<string, unknown> | null): Promise<void>
    verifyIdToken(token: string, checkRevoked?: boolean): Promise<auth.DecodedIdToken>
    createUser(props: Record<string, unknown>): Promise<auth.UserRecord>
    updateUser(uid: string, props: Record<string, unknown>): Promise<auth.UserRecord>
    deleteUser(uid: string): Promise<void>
  }
  export function messaging(app?: unknown): {
    send(message: messaging.Message): Promise<string>
    sendMulticast(message: messaging.MulticastMessage): Promise<messaging.BatchResponse>
    sendEachForMulticast(message: messaging.MulticastMessage): Promise<messaging.BatchResponse>
  }
  export function database(app?: unknown): {
    ref(path?: string): database.Reference
  }
  export function firestore(app?: unknown): import('firebase-admin/firestore').Firestore
}
