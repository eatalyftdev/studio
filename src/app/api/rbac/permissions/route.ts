/**
 * @route   GET /api/rbac/permissions
 * @desc    Return the full permission registry
 * @access  Admin
 */

import { NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { PERMISSION_REGISTRY, ALL_PERMISSION_IDS } from '@/lib/permissions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';


export const GET = withAdminAuth(async () => {
  return NextResponse.json({
    groups: PERMISSION_REGISTRY,
    allPermissionIds: ALL_PERMISSION_IDS,
    total: ALL_PERMISSION_IDS.length,
  });
});
