/**
 * GET /api/admin/notify/routing — defaults + overrides merged (notifications:view).
 * PUT /api/admin/notify/routing { event, rule } — admin override (notifications:manage).
 *   rule: { channels?, priority?, category?, roles?, bypassQuietHours?, sound?, escalateAfterMin? }
 * DELETE /api/admin/notify/routing?event= — reset to defaults.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { NOTIFY_COLLECTIONS } from '@/lib/notify/types';
import { DEFAULT_MATRIX } from '@/lib/notify/matrix';
import { handleCors, withAdminAuth, type AuthContext } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RuleSchema = z.object({
  channels: z.array(z.enum(['inapp', 'webpush', 'expo', 'fcm', 'whatsapp', 'email', 'sms'])).min(1).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  category: z.enum(['orders', 'rides', 'listings', 'messages', 'payments', 'kyc', 'system', 'marketing']).optional(),
  roles: z.array(z.string().max(40)).max(10).optional(),
  bypassQuietHours: z.boolean().optional(),
  sound: z.string().max(120).optional(),
  escalateAfterMin: z.number().int().min(1).max(120).optional(),
});

const PutSchema = z.object({ event: z.string().min(1).max(64), rule: RuleSchema });

export const GET = withAdminAuth(async (request: NextRequest, _auth: AuthContext) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const db = getAdminFirestore();
  const overrides: Record<string, unknown> = {};
  if (db) {
    const snap = await db.collection(NOTIFY_COLLECTIONS.ROUTING).limit(100).get().catch(() => null);
    snap?.docs.forEach((d) => { overrides[d.id] = d.data(); });
  }
  const events = [...new Set([...Object.keys(DEFAULT_MATRIX), ...Object.keys(overrides)])];
  return NextResponse.json({
    events: events.map((event) => ({
      event,
      defaults: (DEFAULT_MATRIX as Record<string, unknown>)[event] ?? null,
      override: overrides[event] ?? null,
    })),
  });
}, 'notifications:view');

export const PUT = withAdminAuth(async (request: NextRequest, _auth: AuthContext) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = PutSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY', issues: parsed.error.issues }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  if (!(parsed.data.event in DEFAULT_MATRIX)) {
    return NextResponse.json({ error: 'UNKNOWN_EVENT' }, { status: 400 });
  }
  await db.collection(NOTIFY_COLLECTIONS.ROUTING).doc(parsed.data.event).set(
    { ...parsed.data.rule, updatedAt: new Date().toISOString() },
    { merge: true },
  );
  return NextResponse.json({ ok: true });
}, 'notifications:manage');

export const DELETE = withAdminAuth(async (request: NextRequest, _auth: AuthContext) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const event = request.nextUrl.searchParams.get('event');
  if (!event) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  await db.collection(NOTIFY_COLLECTIONS.ROUTING).doc(event).delete().catch(() => {});
  return NextResponse.json({ ok: true });
}, 'notifications:manage');

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'GET, PUT, DELETE, OPTIONS' } });
}
