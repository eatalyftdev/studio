/**
 * GET /api/admin/whoami
 *
 * Admin-only self-diagnostic endpoint. Answers "why am I (not) an admin?"
 * for the authenticated caller without exposing any other user's data.
 *
 * Guarded by `withAdminAuth` (no extra permission required), so a non-admin
 * caller receives the standard 403 and a reason-coded `[RBAC] Admin access
 * denied` log entry (reason: NOT_ADMIN).
 *
 * Returns the resolved grant path (admin_uid vs admins/{uid} doc), the
 * effective permissions, whether ADMIN_UID is configured, and the resolved
 * Firestore database id — everything needed to explain a silent 403.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth, ADMIN_ROLES, type AuthContext } from '@/lib/api-auth';
import { firestoreDatabaseId } from '@/lib/firebase/database-id';
import { isAdminConfigured } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const authHeader = request.headers.get('Authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const viaAdminSecret = !!process.env.ADMIN_SECRET && bearer === process.env.ADMIN_SECRET;

  return NextResponse.json({
    ok: true,
    uid: auth.uid,
    email: auth.email,
    role: auth.role,
    roleId: auth.roleId ?? null,
    isSuperAdmin: auth.isSuperAdmin,
    permissions: auth.permissions,
    grantedBy: auth.grantedBy ?? null,
    diagnostics: {
      firebaseAdminConfigured: isAdminConfigured(),
      adminUidConfigured: !!process.env.ADMIN_UID,
      publicAdminUidConfigured: !!process.env.NEXT_PUBLIC_ADMIN_UID,
      adminSecretConfigured: !!process.env.ADMIN_SECRET,
      firestoreDatabaseId: firestoreDatabaseId(),
      recognizedAdminRoles: [...ADMIN_ROLES],
      viaAdminSecret,
      onBehalfOfUid: request.headers.get('x-on-behalf-of-uid') || null,
    },
    timestamp: new Date().toISOString(),
  });
});