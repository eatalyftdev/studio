/**
 * GET /api/admin/security/deleted-accounts — read-only archive (Phase 3).
 *
 * Lists soft-deleted users (`users` where status == 'deleted' or
 * deleted == true). EVERY view is audit-logged (actor + timestamp) as
 * required. No mutation endpoint exists on purpose.
 *
 * Auth: `deleted_accounts:view` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 200);
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const [byStatus, byFlag] = await Promise.all([
    db.collection('users').where('status', '==', 'deleted').limit(limit).get().catch(() => null),
    db.collection('users').where('deleted', '==', true).limit(limit).get().catch(() => null),
  ]);
  const seen = new Map<string, Record<string, unknown>>();
  for (const snap of [byStatus, byFlag]) {
    if (!snap) continue;
    for (const d of snap.docs) {
      if (!seen.has(d.id)) {
        const data = d.data();
        seen.set(d.id, {
          id: d.id,
          email: data.email ?? null,
          displayName: data.displayName ?? data.name ?? null,
          deletedAt: data.deletedAt?.toDate?.()?.toISOString?.() ?? data.deletedAt ?? null,
          reason: data.deletionReason ?? data.deleteReason ?? null,
          // KYC snapshot only — status/tier/result flags, never raw documents.
          kycStatus: data.kycStatus ?? 'unverified',
          kycTier: data.kycTier ?? 0,
        });
      }
    }
  }

  // Mandatory view audit (fire-and-forget, never fails the read).
  db.collection('audit_logs').add({
    action: 'deleted_accounts:view',
    actor_id: auth.uid,
    target_id: null,
    target_type: 'deleted_accounts',
    details: { count: seen.size },
    created_at: new Date(),
  }).catch(() => {});

  return NextResponse.json({ items: [...seen.values()] });
}, 'deleted_accounts:view');
