import { createHash, randomUUID } from 'node:crypto';
import { getAdminFirestore } from '@/lib/firebase-admin';

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(params: {
  uid: string;
  role: string;
  refreshToken: string;
  ipAddress?: string;
  deviceInfo?: string;
}): Promise<string> {
  const sessionId = randomUUID();
  const db = getAdminFirestore();
  if (db) {
    await db.collection('user_sessions').doc(sessionId).set({
      sessionId,
      uid: params.uid,
      role: params.role,
      refreshTokenHash: hashRefreshToken(params.refreshToken),
      ipAddress: params.ipAddress ?? null,
      deviceInfo: params.deviceInfo ?? null,
      status: 'active',
      createdAt: new Date().toISOString(),
    });
  }
  return sessionId;
}

/**
 * Persist the identity carried by a newly issued signed session JWT.
 * Keeping this record in Firestore enables explicit session revocation and
 * ensures subsequent verification sees the same uid and canonical role.
 */
export async function createSessionRecord(
  sessionId: string,
  uid: string,
  role: string,
): Promise<void> {
  if (!sessionId || !uid || !role) {
    throw new Error('SESSION_IDENTITY_REQUIRED');
  }
  const db = getAdminFirestore();
  if (!db) throw new Error('FIRESTORE_UNAVAILABLE');
  await db.collection('user_sessions').doc(sessionId).set({
    sessionId,
    uid,
    role,
    status: 'active',
    createdAt: new Date().toISOString(),
  });
}

export async function rotateRefreshToken(sessionId: string, newToken: string): Promise<void> {
  const db = getAdminFirestore();
  if (db && sessionId) {
    await db.collection('user_sessions').doc(sessionId).set(
      { refreshTokenHash: hashRefreshToken(newToken), rotatedAt: new Date().toISOString() },
      { merge: true },
    ).catch(() => {});
  }
}

export async function revokeSession(sessionId: string): Promise<void> {
  const db = getAdminFirestore();
  if (db && sessionId) {
    await db.collection('user_sessions').doc(sessionId).set(
      { status: 'revoked', revokedAt: new Date().toISOString() },
      { merge: true },
    ).catch(() => {});
  }
}

export async function revokeAllSessions(uid: string): Promise<void> {
  const db = getAdminFirestore();
  if (!db || !uid) return;
  const snap = await db.collection('user_sessions').where('uid', '==', uid).get().catch(() => null);
  if (!snap || snap.empty) return;
  const batch = db.batch();
  snap.docs.forEach((d) => {
    batch.set(d.ref, { status: 'revoked', revokedAt: new Date().toISOString() }, { merge: true });
  });
  await batch.commit().catch(() => {});
}

export async function validateActiveSession(sessionId: string): Promise<boolean> {
  const db = getAdminFirestore();
  if (!db || !sessionId) return true;
  const snap = await db.collection('user_sessions').doc(sessionId).get().catch(() => null);
  if (!snap || !snap.exists) return true;
  return snap.data()?.status !== 'revoked';
}

export async function validateSession(
  sessionId: string,
  _uid?: string,
): Promise<{ valid: boolean; uid?: string; role?: string; refreshToken?: string }> {
  const db = getAdminFirestore();
  if (!db || !sessionId) return { valid: true, uid: _uid };
  const snap = await db.collection('user_sessions').doc(sessionId).get().catch(() => null);
  if (!snap || !snap.exists) return { valid: true, uid: _uid };
  const data = snap.data() || {};
  return {
    valid: data.status !== 'revoked',
    uid: data.uid ?? _uid,
    role: data.role,
    refreshToken: data.refreshTokenHash,
  };
}