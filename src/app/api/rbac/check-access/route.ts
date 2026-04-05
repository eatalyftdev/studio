/**
 * @route   POST /api/rbac/check-access
 * @desc    Check if the caller has a specific permission
 * @body    { permission: string }
 * @access  Admin (any)
 *
 * Used by mobile apps and external clients to verify permissions
 * without exposing the full permission list.
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';


export const POST = withAdminAuth(async (req, auth) => {
  const body = await req.json().catch(() => ({}));
  const { permission } = body;

  if (!permission || typeof permission !== 'string') {
    return NextResponse.json({ error: 'permission field is required.' }, { status: 400 });
  }

  const hasAccess =
    auth.permissions.includes('*') || auth.permissions.includes(permission);

  return NextResponse.json({
    uid: auth.uid,
    permission,
    hasAccess,
    isSuperAdmin: auth.isSuperAdmin,
    role: auth.role,
  });
});

/**
 * @route   GET /api/rbac/check-access
 * @desc    Return the caller's full permission profile
 */
export const GET = withAdminAuth(async (_req, auth) => {
  return NextResponse.json({
    uid: auth.uid,
    role: auth.role,
    roleId: auth.roleId,
    isSuperAdmin: auth.isSuperAdmin,
    permissions: auth.permissions,
  });
});
