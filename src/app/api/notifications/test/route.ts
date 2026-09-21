/**
 * POST /api/notifications/test { userId, event?, entityId? } — admin test send.
 * Requires notifications:broadcast. Uses the real fan-out (dedupe salted with
 * Date.now so tests never collide with production dedupe keys).
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { notifyEvent } from '@/lib/notify/service';
import { handleCors, withAdminAuth, type AuthContext } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  userId: z.string().min(1).max(128),
  event: z.string().min(1).max(64).default('system.announcement'),
  entityId: z.string().min(1).max(128).default('test'),
});

export const POST = withAdminAuth(async (request: NextRequest, _auth: AuthContext) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;
  const reports = await notifyEvent({
    event: b.event as Parameters<typeof notifyEvent>[0]['event'],
    entityId: b.entityId,
    targets: [{ userId: b.userId }],
    params: { title: 'Test notification', body: 'If you see this, fan-out works.' },
    dedupeSalt: `test:${Date.now()}`,
  });
  return NextResponse.json({ ok: true, reports });
}, 'notifications:broadcast');

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
}
