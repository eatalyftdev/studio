/**
 * GET /api/admin/security/audit-logs — audit trail reader (Phase 3).
 *
 * Query: ?action=<prefix>&limit=100. Reads the shared `audit_logs`
 * collection (written by user-admin flows, registry mutations, FX
 * overrides, session revokes, deleted-archive views).
 *
 * Auth: `settings` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import type { Query } from 'firebase-admin/firestore';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (request: NextRequest) => {
  const params = request.nextUrl.searchParams;
  const action = params.get('action')?.trim() || null;
  const limit = Math.min(Math.max(Number(params.get('limit') ?? 100), 1), 500);
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  let query: Query = db.collection('audit_logs').orderBy('created_at', 'desc').limit(limit);
  if (action) query = db.collection('audit_logs').where('action', '==', action).limit(limit);
  const snap = await query.get().catch(() => null);
  if (!snap) return NextResponse.json({ items: [] });
  return NextResponse.json({
    items: snap.docs.map((d) => {
      const v = d.data();
      return {
        id: d.id,
        action: v.action ?? null,
        actor: v.actor_id ?? null,
        target: v.target_id ?? null,
        targetType: v.target_type ?? null,
        details: v.details ?? {},
        createdAt: v.created_at?.toDate?.()?.toISOString?.() ?? v.created_at ?? null,
      };
    }),
  });
}, 'settings');
