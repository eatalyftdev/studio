/**
 * Blocks console (Phase 6).
 *   GET  /api/admin/otp/blocks — active + recent blocks with live countdowns
 *   POST /api/admin/otp/blocks { action: 'unblock', subjectType, subjectValue }
 * Auth: GET `otp:view`, POST `otp:manage`. All mutations audited.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { unblock } from '@/lib/otp/abuse';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function audit(actor: string, action: string, details: unknown) {
  try {
    const db = getAdminFirestore();
    if (!db) return;
    await db.collection('audit_logs').add({
      action: `otp:blocks:${action}`, actor_id: actor, target_id: null, target_type: 'otp_blocks',
      details: details ?? {}, created_at: new Date(),
    });
  } catch {
    // best-effort
  }
}

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 200), 1), 500);
  const { data, error } = await supabaseAdmin.from('otp_blocks').select('*').order('updated_at', { ascending: false }).limit(limit);
  if (error) return NextResponse.json({ error: 'BLOCKS_FAILED', message: error.message }, { status: 500 });
  const now = Date.now();
  const items = ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    ...r,
    // Phones stay hashed at rest; admins see type + strike metadata + countdown.
    active: new Date(r.blocked_until as string).getTime() > now,
    retryAfterSec: Math.max(0, Math.ceil((new Date(r.blocked_until as string).getTime() - now) / 1000)),
  }));
  await audit(auth.uid, 'view', { count: items.length });
  return NextResponse.json({ items });
}, 'otp:view');

const BodySchema = z.object({
  action: z.enum(['unblock']),
  subjectType: z.enum(['phone', 'ip', 'device', 'country']),
  subjectValue: z.string().min(1).max(256),
});

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  await unblock(parsed.data.subjectType, parsed.data.subjectValue);
  await audit(auth.uid, 'unblock', { ...parsed.data });
  return NextResponse.json({ success: true });
}, 'otp:manage');
