/**
 * POST /api/auth/delete-account
 * Full account deletion: Firestore docs → Supabase Storage files → Supabase rows → Firebase Auth.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAdminApp } from '@/lib/firebase-admin';
import { getAuth } from 'firebase-admin/auth';
import { firestoreDatabaseId } from '@/lib/firebase/database-id';
import { getFirestore as getAdminFirestoreRaw } from 'firebase-admin/firestore';
import { verifySession } from '@/lib/session-jwt';
import { cookies } from 'next/headers';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getSupabaseAdmin() {
  const url  = process.env.SUPABASE_URL!;
  const key  = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function deleteStorageFolder(supabase: ReturnType<typeof getSupabaseAdmin>, bucket: string, prefix: string) {
  const { data: files } = await supabase.storage.from(bucket).list(prefix, { limit: 200 });
  if (files && files.length > 0) {
    const paths = files.map(f => `${prefix}/${f.name}`);
    await supabase.storage.from(bucket).remove(paths);
  }
}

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
  const supabase  = getSupabaseAdmin();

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

  // Delete user bus_bookings / orders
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

  // 2. Delete Supabase Storage files
  for (const [bucket, prefix] of [
    ['avatars',    uid],
    ['kyc-docs',   uid],
    ['driver-docs', uid],
  ] as const) {
    try {
      await deleteStorageFolder(supabase, bucket, prefix);
      results[`storage:${bucket}`] = 'deleted';
    } catch (e: any) {
      results[`storage:${bucket}`] = `error: ${e.message}`;
    }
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
