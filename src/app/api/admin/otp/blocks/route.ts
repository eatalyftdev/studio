/**
 * Blocks console (Phase 6).
 *   GET  /api/admin/otp/blocks — active + recent blocks with live countdowns
 *   POST /api/admin/otp/blocks { action: 'unblock', subjectType, subjectValue }
 * Auth: GET `otp:view`, POST `otp:manage`. All mutations audited.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';
import { unblock } from '@/lib/otp/abuse';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function audit(actor: string, action: string, details: unknown) {
  try {
    await writeAdminAuditLog({
      actorUid: actor,
      action: `otp:blocks:${action}`,
      targetType: 'otp_blocks',
      details: (details ?? {}) as Record<string, unknown>,
    });
  } catch {
    // best-effort
  }
}

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 200), 1), 500);
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ items: [] });
  const snap = await db.collection('otp_blocks').orderBy('updatedAt', 'desc').limit(limit).get();
  const now = Date.now();
  const items = snap.docs.map((d) => {
    const r = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      ...r,
      active: new Date(r.blocked_until as string).getTime() > now,
      retryAfterSec: Math.max(0, Math.ceil((new Date(r.blocked_until as string).getTime() - now) / 1000)),
    };
  });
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
