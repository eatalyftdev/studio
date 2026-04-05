/**
 * @route   PUT /api/rbac/roles/:roleId
 * @desc    Update a custom role's permissions
 * @access  Super Admin
 *
 * @route   DELETE /api/rbac/roles/:roleId
 * @desc    Delete a custom role
 * @access  Super Admin
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export const PUT = withAdminAuth(async (req, auth, params) => {
  if (!auth.isSuperAdmin) {
    return NextResponse.json({ error: 'Only Super Admins can update roles.' }, { status: 403 });
  }

  const roleId = params?.roleId;
  if (!roleId) return NextResponse.json({ error: 'roleId is required.' }, { status: 400 });

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'Database offline' }, { status: 503 });

  const roleRef = db.collection('roles').doc(roleId);
  const roleSnap = await roleRef.get();
  if (!roleSnap.exists) return NextResponse.json({ error: 'Role not found.' }, { status: 404 });
  if (roleSnap.data()?.isSystem) return NextResponse.json({ error: 'Cannot modify a system role.' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const updates: Record<string, any> = { updatedAt: Timestamp.now() };
  if (body.name) updates.name = String(body.name).trim();
  if (body.description !== undefined) updates.description = String(body.description).trim();
  if (Array.isArray(body.permissions)) updates.permissions = body.permissions;

  await roleRef.update(updates);

  await db.collection('audit_logs').add({
    action: 'role_updated',
    actorId: auth.uid,
    targetId: roleId,
    targetType: 'role',
    details: updates,
    timestamp: Timestamp.now(),
  });

  return NextResponse.json({ success: true });
});

export const DELETE = withAdminAuth(async (_req, auth, params) => {
  if (!auth.isSuperAdmin) {
    return NextResponse.json({ error: 'Only Super Admins can delete roles.' }, { status: 403 });
  }

  const roleId = params?.roleId;
  if (!roleId) return NextResponse.json({ error: 'roleId is required.' }, { status: 400 });

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'Database offline' }, { status: 503 });

  const roleRef = db.collection('roles').doc(roleId);
  const roleSnap = await roleRef.get();
  if (!roleSnap.exists) return NextResponse.json({ error: 'Role not found.' }, { status: 404 });
  if (roleSnap.data()?.isSystem) return NextResponse.json({ error: 'Cannot delete a system role.' }, { status: 403 });

  await roleRef.delete();

  await db.collection('audit_logs').add({
    action: 'role_deleted',
    actorId: auth.uid,
    targetId: roleId,
    targetType: 'role',
    details: { name: roleSnap.data()?.name },
    timestamp: Timestamp.now(),
  });

  return NextResponse.json({ success: true });
});
