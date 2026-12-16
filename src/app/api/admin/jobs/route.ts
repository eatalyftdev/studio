/**
 * GET|PATCH /api/admin/jobs — Handyman & Nanny job queues.
 *
 * GET  — lists handyman_jobs + nanny_jobs joined with provider profiles.
 *        Filters: ?vertical=handyman|nanny&status=&userId=&limit=100
 * PATCH — updates a job's status. Body: { id, vertical, status }.
 *
 * Auth: `handyman_jobs` / `nanny_jobs` permission respectively.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import type { Firestore } from 'firebase-admin/firestore';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VERTICALS = ['handyman', 'nanny'] as const;
type Vertical = typeof VERTICALS[number];

const JOB_STATUSES = ['requested', 'accepted', 'in_progress', 'completed', 'cancelled'] as const;

const PatchBody = z.object({
  id: z.string().min(1).max(128),
  vertical: z.enum(['handyman', 'nanny']),
  status: z.enum(['requested', 'accepted', 'in_progress', 'completed', 'cancelled']),
});

async function audit(actor: string, action: string, targetId: string, details: Record<string, unknown>): Promise<void> {
  try { await writeAdminAuditLog({ actorUid: actor, action, targetType: 'job', targetId, details }); } catch { /* best-effort */ }
}

function collectionFor(db: Firestore, vertical: Vertical) {
  return db.collection(vertical === 'handyman' ? 'handyman_jobs' : 'nanny_jobs');
}

function profileCollectionFor(vertical: Vertical) {
  return vertical === 'handyman' ? 'handymen' : 'nannies';
}

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const p = request.nextUrl.searchParams;
  const vertical = (p.get('vertical') || 'handyman') as Vertical;
  const status = p.get('status') || '';
  const userId = p.get('userId') || '';
  const limit = Math.min(Math.max(Number(p.get('limit') ?? 100), 1), 300);
  if (!VERTICALS.includes(vertical as any)) {
    return NextResponse.json({ error: 'INVALID_VERTICAL' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 500 });

  let q = collectionFor(db, vertical).orderBy('scheduledAt', 'desc').limit(limit * 2);
  if (status) q = q.where('status', '==', status);
  if (userId) q = q.where('userId', '==', userId);

  const snap = await q.get();
  const rows = snap.docs.map(d => ({ id: d.id, ...d.data() })) as Array<Record<string, unknown>>;

  // Join provider profiles.
  const providerIds = [...new Set(rows.map((r) => r[vertical === 'handyman' ? 'handymanId' : 'nannyId'] as string).filter((v): v is string => !!v))];
  const providerById = new Map<string, Record<string, unknown>>();
  if (providerIds.length > 0) {
    await Promise.all(providerIds.map(async (pid) => {
      try {
        const snap = await db.collection(profileCollectionFor(vertical)).doc(pid).get();
        if (snap.exists) providerById.set(pid, snap.data() as Record<string, unknown>);
      } catch { /* best-effort */ }
    }));
  }

  const items = rows.map((r) => ({
    id: r.id,
    vertical,
    userId: r.userId,
    providerId: r[vertical === 'handyman' ? 'handymanId' : 'nannyId'],
    category: r.category || r.serviceType,
    status: r.status,
    scheduledAt: r.scheduledAt,
    cost: r.estimatedCost ?? r.totalCost,
    address: r.address,
    provider: providerById.get(r[vertical === 'handyman' ? 'handymanId' : 'nannyId'] as string) ?? null,
  }));

  await audit(auth.uid, `jobs:${vertical}:view`, 'all', { vertical, status, userId, count: items.length });
  return NextResponse.json({ items, vertical });
}, 'handyman_jobs');

export const PATCH = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = PatchBody.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected { id, vertical: handyman|nanny, status }.' }, { status: 400 });
  }
  const { id, vertical, status } = parsed.data;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 500 });

  const ref = collectionFor(db, vertical).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return NextResponse.json({ error: 'NO_JOB' }, { status: 404 });

  await ref.update({ status, updatedAt: new Date() });

  await audit(auth.uid, `jobs:${vertical}:status:${status}`, id, { vertical, status, previousStatus: (snap.data() as Record<string, unknown>).status });

  return NextResponse.json({ success: true, id, status });
});
