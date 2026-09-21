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
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function audit(actor: string, action: string, id: string | null, details: unknown) {
  try {
    const db = getAdminFirestore();
    if (!db) return;
    await db.collection('audit_logs').add({
      action: `listing_reports:${action}`, actor_id: actor, target_id: id, target_type: 'listing_report',
      details: details ?? {}, created_at: new Date(),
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
  const { data, error } = await supabaseAdmin.from('listing_reports').select('*').eq('status', status).order('created_at', { ascending: false }).limit(limit);
  if (error) return NextResponse.json({ error: 'QUEUE_FAILED', message: error.message }, { status: 500 });
  await audit(auth.uid, 'view', status, { count: (data ?? []).length });
  return NextResponse.json({ items: data ?? [] });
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
  const { data: report } = await supabaseAdmin.from('listing_reports').select('listing_id').eq('id', parsed.data.id).maybeSingle();
  if (!report) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const { error } = await supabaseAdmin.from('listing_reports').update({ status: parsed.data.status }).eq('id', parsed.data.id);
  if (error) return NextResponse.json({ error: 'RESOLVE_FAILED', message: error.message }, { status: 500 });
  if (parsed.data.retireListing && parsed.data.status === 'resolved') {
    await supabaseAdmin.from('listings').update({ status: 'expired', updated_at: new Date().toISOString() }).eq('id', (report as { listing_id: string }).listing_id);
  }
  await audit(auth.uid, `resolve:${parsed.data.status}`, parsed.data.id, { retire: !!parsed.data.retireListing });
  return NextResponse.json({ success: true });
}, 'content');
