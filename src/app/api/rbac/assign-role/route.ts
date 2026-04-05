/**
 * @route   POST /api/rbac/assign-role
 * @desc    Assign a custom role to an admin user
 * @body    { adminId: string, roleId: string | null }
 * @access  Super Admin
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';


const SUPER_ADMIN_UID = process.env.ADMIN_UID || '';

export const POST = withAdminAuth(async (req, auth) => {
  if (!auth.isSuperAdmin) {
    return NextResponse.json({ error: 'Only Super Admins can assign roles.' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const { adminId, roleId } = body;

  if (!adminId) return NextResponse.json({ error: 'adminId is required.' }, { status: 400 });
  if (adminId === SUPER_ADMIN_UID) {
    return NextResponse.json({ error: 'Cannot modify the super admin account.' }, { status: 403 });
  }

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'Database offline' }, { status: 503 });

  const adminRef = db.collection('admins').doc(adminId);
  const adminSnap = await adminRef.get();
  if (!adminSnap.exists) return NextResponse.json({ error: 'Admin not found.' }, { status: 404 });

  if (roleId) {
    const roleSnap = await db.collection('roles').doc(roleId).get();
    if (!roleSnap.exists) return NextResponse.json({ error: 'Role not found.' }, { status: 404 });
  }

  await adminRef.update({ roleId: roleId || null, updatedAt: Timestamp.now() });

  await db.collection('audit_logs').add({
    action: 'role_assigned',
    actorId: auth.uid,
    targetId: adminId,
    targetType: 'admin',
    details: { roleId },
    timestamp: Timestamp.now(),
  });

  return NextResponse.json({ success: true });
});
