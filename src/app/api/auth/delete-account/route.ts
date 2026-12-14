/**
 * POST /api/auth/delete-account
 * Full account deletion: Firestore docs -> Firebase Storage files -> Push tokens -> Firebase Auth.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAdminApp } from '@/lib/firebase-admin';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';
import { firestoreDatabaseId } from '@/lib/firebase/database-id';
import { getFirestore as getAdminFirestoreRaw } from 'firebase-admin/firestore';
import { verifySession } from '@/lib/session-jwt';
import { cookies } from 'next/headers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get('__eatalyft_session')?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let uid: string;
  try {
    const payload = await verifySession(sessionCookie);
    if (!payload?.uid) throw new Error('No UID in session');
    uid = payload.uid as string;
  } catch {
    return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
  }

  const app = getAdminApp();
  if (!app) return NextResponse.json({ error: 'Server not configured' }, { status: 500 });

  const adminAuth = getAuth(app);
  const adminDb   = getAdminFirestoreRaw(app, firestoreDatabaseId());
  const results: Record<string, string> = {};

  // 1. Delete Firestore documents
  const firestoreDocs = [
    `users/${uid}`,
    `kyc/${uid}`,
    `user_preferences/${uid}`,
    `drivers/${uid}`,
    `wallets/${uid}`,
  ];
  for (const path of firestoreDocs) {
    try {
      await adminDb.doc(path).delete();
      results[path] = 'deleted';
    } catch (e: any) {
      results[path] = `skipped: ${e.message}`;
    }
  }

  // Delete agencies where ownerUid == uid
  try {
    const agenciesSnap = await adminDb.collection('agencies').where('ownerUid', '==', uid).get();
    const batch = adminDb.batch();
    agenciesSnap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    results['agencies'] = `${agenciesSnap.size} deleted`;
  } catch (e: any) {
    results['agencies'] = `error: ${e.message}`;
  }

  // Delete user bus_bookings / orders / rides
  for (const coll of ['bus_bookings', 'orders', 'rides']) {
    try {
      const snap = await adminDb.collection(coll).where('userId', '==', uid).limit(100).get();
      if (!snap.empty) {
        const batch = adminDb.batch();
        snap.docs.forEach(d => batch.delete(d.ref));
        await batch.commit();
      }
      results[coll] = `${snap.size} deleted`;
    } catch (e: any) {
      results[coll] = `error: ${e.message}`;
    }
  }

  // 2. Delete Firebase Storage files under user folders
  try {
    const bucket = getStorage(app).bucket();
    for (const prefix of [`avatars/${uid}/`, `kyc-docs/${uid}/`, `driver-docs/${uid}/`]) {
      await bucket.deleteFiles({ prefix }).catch(() => {});
      results[`storage:${prefix}`] = 'cleaned';
    }
  } catch (e: any) {
    results['storage'] = `skipped: ${e.message}`;
  }

  // 2b. Revoke all push tokens — deleted accounts receive nothing.
  try {
    const { revokeAllUserTokens } = await import('@/lib/notify/service');
    const n = await revokeAllUserTokens(uid);
    results['push_tokens'] = `${n} revoked`;
  } catch (e: any) {
    results['push_tokens'] = `error: ${e.message}`;
  }

  // 3. Delete Firebase Auth account
  try {
    await adminAuth.deleteUser(uid);
    results['firebase_auth'] = 'deleted';
  } catch (e: any) {
    results['firebase_auth'] = `error: ${e.message}`;
  }

  // 4. Clear session cookie
  const response = NextResponse.json({ success: true, results });
  response.cookies.set('__eatalyft_session', '', { maxAge: 0, path: '/' });
  return response;
}