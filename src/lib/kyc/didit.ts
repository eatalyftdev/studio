import { getAdminFirestore } from '@/lib/firebase-admin';
import crypto from 'crypto';

export type DiditStatus = 'Approved' | 'Declined' | 'In Review';

export interface DiditSession {
  sessionId: string;
  url: string;
  status: DiditStatus;
  uid: string;
  createdAt: number;
}

export async function createDiditSession(uid: string, kind: 'kyc' | 'kyb'): Promise<DiditSession> {
  const db = getAdminFirestore();
  if (!db) throw new Error('Firestore unavailable');
  const sessionId = crypto.randomUUID();
  const collection = kind === 'kyc' ? 'kyc_sessions' : 'kyb_verifications';
  const session: DiditSession = {
    sessionId,
    url: `https://verification.didit.me/session/${sessionId}`,
    status: 'In Review',
    uid,
    createdAt: Date.now(),
  };
  await db.collection(collection).doc(sessionId).set({ ...session, kind });
  return session;
}

export function verifyDiditWebhookSignature(payload: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

export async function applyDiditStatus(uid: string, sessionId: string, status: DiditStatus): Promise<void> {
  const db = getAdminFirestore();
  if (!db) throw new Error('Firestore unavailable');
  await db.collection('users').doc(uid).set({ kycStatus: status === 'Approved' ? 'verified' : 'pending' }, { merge: true });
  await db.collection('kyc_sessions').doc(sessionId).set({ status }, { merge: true });
}