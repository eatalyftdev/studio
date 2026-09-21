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

// ─── Atomic email claim (duplicate-registration race fix) ───────────────────
//
// Uniqueness was enforced read-then-write (emailExists → set), so two
// concurrent signups with the same email could both pass the check and create
// two accounts. The claim doc has a DETERMINISTIC id derived from the email,
// so Firestore's create-if-absent gives us an atomic reservation: the loser
// of the race gets ALREADY_EXISTS (gRPC code 6) and the route maps it to 409.

export const EMAIL_CLAIM_COLLECTION = 'user_index_claims';

export function emailClaimDocId(email: string): string {
  return encodeURIComponent(email.toLowerCase().trim());
}

/**
 * Atomically reserve an email for a uid. Throws an error with `code === 6`
 * (ALREADY_EXISTS) when the email is already claimed — including by a
 * concurrent signup that passed its emailExists pre-check.
 */
export async function claimEmail(email: string, uid: string): Promise<void> {
  const firestore = await db();
  if (!firestore) throw new Error('DB_OFFLINE');
  const ref = firestore.collection(EMAIL_CLAIM_COLLECTION).doc(emailClaimDocId(email));
  await firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      const err = new Error('EMAIL_TAKEN') as Error & { code: number };
      err.code = 6; // mirror Firestore ALREADY_EXISTS so callers have one check
      throw err;
    }
    tx.create(ref, {
      uid,
      email: email.toLowerCase().trim(),
      claimedAt: FieldValue.serverTimestamp(),
    });
  });
}

/** Release an email claim (compensation when a later signup step fails). */
export async function releaseEmailClaim(email: string): Promise<void> {
  const firestore = await db();
  if (!firestore) return;
  await firestore.collection(EMAIL_CLAIM_COLLECTION).doc(emailClaimDocId(email)).delete().catch(() => {});
}

/** True when a Firestore/transaction error means "already exists" (code 6). */
export function isAlreadyExistsError(err: unknown): boolean {
  return (err as { code?: number | string })?.code === 6;
}
