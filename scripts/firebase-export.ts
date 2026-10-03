import * as admin from "firebase-admin";
import { firestoreDatabaseId } from "../src/lib/firebase/database-id";

let _app: admin.app.App | null = null;

export function getFirebaseAdmin(): admin.app.App {
  if (_app) return _app;

  if (admin.apps.length > 0) {
    _app = admin.apps[0]!;
    return _app;
  }

  const envJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (envJson) {
    const serviceAccount = JSON.parse(envJson);
    _app = admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    });
  } else {
    const privateKey = (process.env.FB_PRIVATE_KEY || "").replace(/\\n/g, "\n");
    _app = admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FB_PROJECT_ID!,
        clientEmail: process.env.FB_CLIENT_EMAIL!,
        privateKey,
      }),
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    });
  }
  return _app;
}

/**
 * MUST pass the named database. `App.firestore()` with no argument resolves to
 * `(default)`, which does not exist on this project — reads would come back
 * empty (or NOT_FOUND) while the app happily serves data from `eatalyft`.
 *
 * Named `getNamedFirestore`, NOT `getFirestore`: this wrapper shadows the
 * firebase-admin export of the same name, and the repo's CI guard
 * (tests/firestore-database-id.test.ts) is a text scanner that cannot tell a
 * local wrapper from the admin import — so `getFirestore()` call sites below
 * were reported as bare calls targeting `(default)` even though this function
 * supplies the database ID. The distinct name keeps the guard strict.
 */
export function getNamedFirestore(): admin.firestore.Firestore {
  return getFirebaseAdmin().firestore(firestoreDatabaseId());
}

export function getAuth(): admin.auth.Auth {
  return getFirebaseAdmin().auth();
}

export function getStorage(): admin.storage.Storage {
  return getFirebaseAdmin().storage();
}

export async function listAllAuthUsers(): Promise<admin.auth.UserRecord[]> {
  const auth = getAuth();
  const users: admin.auth.UserRecord[] = [];
  let pageToken: string | undefined;

  do {
    const result = await auth.listUsers(1000, pageToken);
    users.push(...result.users);
    pageToken = result.pageToken;
  } while (pageToken);

  return users;
}

export async function getAllDocs(
  collectionPath: string
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const db = getNamedFirestore();
  const snap = await db.collection(collectionPath).get();
  return snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }));
}

export async function getAllSubDocs(
  parentPath: string,
  subCollection: string
): Promise<Array<{ parentId: string; id: string; data: Record<string, unknown> }>> {
  const db = getNamedFirestore();
  const parentSnap = await db.collection(parentPath).get();
  const results: Array<{ parentId: string; id: string; data: Record<string, unknown> }> = [];

  for (const parent of parentSnap.docs) {
    const subSnap = await parent.ref.collection(subCollection).get();
    for (const sub of subSnap.docs) {
      results.push({
        parentId: parent.id,
        id: sub.id,
        data: sub.data() as Record<string, unknown>,
      });
    }
  }
  return results;
}

export async function countCollection(collectionPath: string): Promise<number> {
  const db = getNamedFirestore();
  try {
    const snap = await db.collection(collectionPath).count().get();
    return snap.data().count;
  } catch {
    const snap = await db.collection(collectionPath).get();
    return snap.size;
  }
}

export function toTimestamp(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof admin.firestore.Timestamp) return val.toDate().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string") return val;
  if (typeof val === "object" && (val as Record<string, unknown>)._seconds) {
    return new Date(
      ((val as Record<string, unknown>)._seconds as number) * 1000
    ).toISOString();
  }
  return null;
}

export function safeStr(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  return String(val);
}

export function safeNum(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const n = Number(val);
  return isNaN(n) ? null : n;
}

export function safeBool(val: unknown): boolean {
  return val === true || val === "true" || val === 1;
}
