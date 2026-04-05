/**
 * @route   GET /api/rbac/roles
 * @desc    List all custom roles
 * @access  Admin
 *
 * @route   POST /api/rbac/roles
 * @desc    Create a new custom role
 * @access  Super Admin
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';


export const GET = withAdminAuth(async (_req, auth) => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'Database offline' }, { status: 503 });

  const snap = await db.collection('roles').orderBy('createdAt', 'desc').get();
  const roles = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return NextResponse.json({ roles });
});

export const POST = withAdminAuth(async (req, auth) => {
  if (!auth.isSuperAdmin) {
    return NextResponse.json({ error: 'Only Super Admins can create roles.' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const { name, description, permissions } = body;

  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    return NextResponse.json({ error: 'name is required.' }, { status: 400 });
  }
  if (!Array.isArray(permissions) || permissions.length === 0) {
    return NextResponse.json({ error: 'permissions array is required.' }, { status: 400 });
  }

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'Database offline' }, { status: 503 });

  const ref = await db.collection('roles').add({
    name: name.trim(),
    description: description?.trim() || '',
    permissions,
    isSystem: false,
    createdBy: auth.uid,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });

  await db.collection('audit_logs').add({
    action: 'role_created',
    actorId: auth.uid,
    targetId: ref.id,
    targetType: 'role',
    details: { name, permissions },
    timestamp: Timestamp.now(),
  });

  return NextResponse.json({ id: ref.id }, { status: 201 });
});
