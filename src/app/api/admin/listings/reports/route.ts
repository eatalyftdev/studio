/**
 * Admin reports/abuse queue (Phase 4).
 *   GET  /api/admin/listings/reports?status=&limit
 *   POST /api/admin/listings/reports { id, status: reviewing|resolved|dismissed }
 * Resolving can optionally retire the listing ({ retireListing: true } → expired).
 * Auth: `content`. All actions audited.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function audit(actor: string, action: string, id: string | null, details: unknown) {
  try {
    await writeAdminAuditLog({
      actorUid: actor,
      action: `listing_reports:${action}`,
      targetType: 'listing_report',
      targetId: id ?? '',
      details: (details ?? {}) as Record<string, unknown>,
    });
  } catch {
    // best-effort
  }
}

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const status = request.nextUrl.searchParams.get('status') || 'open';
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 300);
  if (!['open', 'reviewing', 'resolved', 'dismissed'].includes(status)) {
    return NextResponse.json({ error: 'INVALID_STATUS' }, { status: 400 });
  }
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ items: [] });
  const snap = await db.collection('listing_reports')
    .where('status', '==', status)
    .orderBy('created_at', 'desc')
    .limit(limit)
    .get();
  const items = snap.docs.map((d) => d.data());
  await audit(auth.uid, 'view', status, { count: items.length });
  return NextResponse.json({ items });
}, 'content');

const ResolveSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['reviewing', 'resolved', 'dismissed']),
  retireListing: z.boolean().optional(),
});

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = ResolveSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const reportRef = db.collection('listing_reports').doc(parsed.data.id);
  const reportSnap = await reportRef.get();
  if (!reportSnap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const report = reportSnap.data() as Record<string, unknown>;

  await reportRef.update({ status: parsed.data.status });
  if (parsed.data.retireListing && parsed.data.status === 'resolved') {
    const listingId = report.listing_id as string;
    await db.collection('listings').doc(listingId).update({ status: 'expired', updated_at: new Date().toISOString() });
  }
  await audit(auth.uid, `resolve:${parsed.data.status}`, parsed.data.id, { retire: !!parsed.data.retireListing });
  return NextResponse.json({ success: true });
}, 'content');
