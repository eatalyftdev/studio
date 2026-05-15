/**
 * @fileOverview EataLyft — Firestore Session Store
 *
 * Manages `auth_sessions` documents.
 *
 * Each login issues a NEW session document. On refresh, the old refresh
 * token is invalidated and a fresh one is written (rotation). On logout the
 * document is soft-deleted (revoked = true).
 *
 * Schema: see SessionDoc in types.ts
 */

import { v4 as uuidv4 } from 'uuid';
import { FieldValue } from 'firebase-admin/firestore';
import { COLLECTIONS } from './collections';
import type { SessionDoc, UserRole } from './types';
import { REFRESH_TTL } from './types';

async function db() {
  const { getAdminFirestore } = await import('@/lib/firebase-admin');
  return getAdminFirestore();
}

// ─── Create ───────────────────────────────────────────────────────────────────

export interface CreateSessionOpts {
  uid: string;
  role: UserRole;
  refreshToken: string;
  ipAddress?: string;
  deviceInfo?: string;
}

/** Persist a new session document and return the sessionId. */
export async function createSession(opts: CreateSessionOpts): Promise<string> {
  const firestore = await db();
  if (!firestore) throw new Error('Firestore not initialized');
  const sessionId = uuidv4();
  const expiresAt = Math.floor(Date.now() / 1000) + REFRESH_TTL;

  const doc: Omit<SessionDoc, 'createdAt'> & { createdAt: any } = {
    sessionId,
    uid:          opts.uid,
    role:         opts.role,
    refreshToken: opts.refreshToken,
    expiresAt,
    createdAt:    FieldValue.serverTimestamp(),
    ipAddress:    opts.ipAddress,
    deviceInfo:   opts.deviceInfo,
    revoked:      false,
  };

  await firestore.collection(COLLECTIONS.SESSIONS).doc(sessionId).set(doc);
  return sessionId;
}

// ─── Read ─────────────────────────────────────────────────────────────────────

/** Fetch a session by ID. Returns null if not found. */
export async function getSession(sessionId: string): Promise<SessionDoc | null> {
  const firestore = await db();
  if (!firestore) return null;
  const snap = await firestore.collection(COLLECTIONS.SESSIONS).doc(sessionId).get();
  if (!snap.exists) return null;
  return snap.data() as SessionDoc;
}

// ─── Validate ─────────────────────────────────────────────────────────────────

/** Return the session only if it is valid (not revoked, not expired). */
export async function validateSession(sessionId: string): Promise<SessionDoc | null> {
  const session = await getSession(sessionId);
  if (!session) return null;
  if (session.revoked) return null;
  if (Math.floor(Date.now() / 1000) > session.expiresAt) return null;
  return session;
}

// ─── Rotate Refresh Token ─────────────────────────────────────────────────────

/** Replace the refresh token on an existing session (token rotation). */
export async function rotateRefreshToken(sessionId: string, newRefreshToken: string): Promise<void> {
  const firestore = await db();
  if (!firestore) return;
  const newExpiresAt = Math.floor(Date.now() / 1000) + REFRESH_TTL;
  await firestore.collection(COLLECTIONS.SESSIONS).doc(sessionId).update({
    refreshToken: newRefreshToken,
    expiresAt:    newExpiresAt,
  });
}

// ─── Revoke ───────────────────────────────────────────────────────────────────

/** Soft-delete a session (logout). */
export async function revokeSession(sessionId: string): Promise<void> {
  const firestore = await db();
  if (!firestore) return;
  await firestore.collection(COLLECTIONS.SESSIONS).doc(sessionId).update({
    revoked: true,
  });
}

/** Revoke ALL active sessions for a user (force re-login on all devices). */
export async function revokeAllSessions(uid: string): Promise<void> {
  const firestore = await db();
  if (!firestore) return;
  const snap = await firestore
    .collection(COLLECTIONS.SESSIONS)
    .where('uid', '==', uid)
    .where('revoked', '==', false)
    .get();

  const batch = firestore.batch();
  snap.docs.forEach(doc => batch.update(doc.ref, { revoked: true }));
  await batch.commit();
}
