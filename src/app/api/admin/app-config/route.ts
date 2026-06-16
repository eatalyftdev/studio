import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/app-config
 * Returns all remote config keys.
 */
export const GET = withAuth(async (req: NextRequest, decoded) => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  const snap = await db.collection('app_remote_config').orderBy('configKey').get();
  const configs = snap.docs
    .filter((d) => d.id !== '_init')
    .map((d) => ({ id: d.id, ...d.data() }));

  return NextResponse.json({ configs });
}, { requireRole: 'admin' });

/**
 * PATCH /api/admin/app-config
 * Upsert a config key.
 * Body: { configKey, configValue, targetApps?, targetRoles?, description? }
 */
export const PATCH = withAuth(async (req: NextRequest, decoded) => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  let body: any = {};
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const { configKey, configValue, targetApps, targetRoles, description, isActive } = body;
  if (!configKey || configValue === undefined) {
    return NextResponse.json({ error: 'configKey and configValue are required' }, { status: 400 });
  }

  const docRef = db.collection('app_remote_config').doc(configKey);
  await docRef.set({
    configKey,
    configValue,
    targetApps:  targetApps  ?? ['user', 'driver', 'agent', 'vendor'],
    targetRoles: targetRoles ?? [],
    isActive:    isActive    ?? true,
    description: description ?? '',
    updatedBy:   decoded.uid,
    updatedAt:   FieldValue.serverTimestamp(),
  }, { merge: true });

  return NextResponse.json({ success: true, configKey });
}, { requireRole: 'admin' });

/**
 * DELETE /api/admin/app-config?key=<configKey>
 * Soft-delete (set isActive=false).
 */
export const DELETE = withAuth(async (req: NextRequest, decoded) => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  const key = req.nextUrl.searchParams.get('key');
  if (!key) return NextResponse.json({ error: 'key param required' }, { status: 400 });

  await db.collection('app_remote_config').doc(key).set(
    { isActive: false, updatedBy: decoded.uid, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  return NextResponse.json({ success: true });
}, { requireRole: 'admin' });
