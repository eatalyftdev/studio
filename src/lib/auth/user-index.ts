/**
 * @fileOverview EataLyft — User Index
 *
 * `user_index` is a lightweight lookup collection that maps email/phone → uid + role.
 * It lets the login endpoint find which collection to query without scanning all five.
 *
 * Schema: { uid, role, email, phone? }
 */

import { COLLECTIONS } from './collections';
import type { UserIndexDoc, UserRole } from './types';
import { FieldValue } from 'firebase-admin/firestore';

async function db() {
  const { getAdminFirestore } = await import('@/lib/firebase-admin');
  return getAdminFirestore();
}

// ─── Write ────────────────────────────────────────────────────────────────────

/** Upsert an entry in the user index (called on signup). */
export async function upsertUserIndex(doc: UserIndexDoc): Promise<void> {
  const firestore = await db();
  if (!firestore) return;
  await firestore.collection(COLLECTIONS.USER_INDEX).doc(doc.uid).set(
    { ...doc, updatedAt: FieldValue.serverTimestamp() },
    { merge: true }
  );
}

// ─── Read ─────────────────────────────────────────────────────────────────────

/** Look up a user by email. Returns null if not found. */
export async function findByEmail(email: string): Promise<UserIndexDoc | null> {
  const firestore = await db();
  if (!firestore) return null;
  const snap = await firestore
    .collection(COLLECTIONS.USER_INDEX)
    .where('email', '==', email.toLowerCase().trim())
    .limit(1)
    .get();
  if (snap.empty) return null;
  return snap.docs[0].data() as UserIndexDoc;
}

/** Look up a user by phone. Returns null if not found. */
export async function findByPhone(phone: string): Promise<UserIndexDoc | null> {
  const firestore = await db();
  if (!firestore) return null;
  const snap = await firestore
    .collection(COLLECTIONS.USER_INDEX)
    .where('phone', '==', phone.trim())
    .limit(1)
    .get();
  if (snap.empty) return null;
  return snap.docs[0].data() as UserIndexDoc;
}

/** Look up by email, scoped to a specific role (prevents cross-role collisions). */
export async function findByEmailAndRole(email: string, role: UserRole): Promise<UserIndexDoc | null> {
  const firestore = await db();
  if (!firestore) return null;
  const snap = await firestore
    .collection(COLLECTIONS.USER_INDEX)
    .where('email', '==', email.toLowerCase().trim())
    .where('role', '==', role)
    .limit(1)
    .get();
  if (snap.empty) return null;
  return snap.docs[0].data() as UserIndexDoc;
}

/** Check if an email is already taken (any role). */
export async function emailExists(email: string): Promise<boolean> {
  const firestore = await db();
  if (!firestore) return false;
  const snap = await firestore
    .collection(COLLECTIONS.USER_INDEX)
    .where('email', '==', email.toLowerCase().trim())
    .limit(1)
    .get();
  return !snap.empty;
}

/** Check if a phone is already taken. */
export async function phoneExists(phone: string): Promise<boolean> {
  const firestore = await db();
  if (!firestore) return false;
  const snap = await firestore
    .collection(COLLECTIONS.USER_INDEX)
    .where('phone', '==', phone.trim())
    .limit(1)
    .get();
  return !snap.empty;
}

/** Remove an entry from the user index (e.g. account deletion). */
export async function removeUserIndex(uid: string): Promise<void> {
  const firestore = await db();
  if (!firestore) return;
  await firestore.collection(COLLECTIONS.USER_INDEX).doc(uid).delete();
}
