/**
 * GET  /api/dispatch/alerts — my unacknowledged urgent order alerts.
 *   Runs the escalation sweep: unacked urgent items older than
 *   `escalateAfterMin` (admin override `notification_routing/order.placed`,
 *   default 5) escalate once to admins (dedupe-guarded).
 * POST /api/dispatch/alerts { notificationId } — acknowledge (stops sound loop).
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { NOTIFY_COLLECTIONS } from '@/lib/notify/types';
import { notifyEvent } from '@/lib/notify/service';
import { DEFAULT_ESCALATE_MIN, isEscalationDue } from '@/lib/notify/order-workflow';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, withAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AckSchema = z.object({ notificationId: z.string().min(1).max(128) });

export const GET = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/dispatch/alerts', 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const snap = await db
    .collection(NOTIFY_COLLECTIONS.ITEMS(decoded.uid))
    .where('priority', '==', 'urgent')
    .where('acknowledgedAt', '==', null)
    .orderBy('createdAt', 'desc')
    .limit(10)
    .get()
    .catch(() => null);

  const alerts = (snap?.docs ?? []).map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));

  // Escalation sweep (piggybacked — no cron required).
  const routing = await db.collection(NOTIFY_COLLECTIONS.ROUTING).doc('order.placed').get().catch(() => null);
  const escalateMin = Number((routing?.data() as { escalateAfterMin?: unknown } | undefined)?.escalateAfterMin ?? DEFAULT_ESCALATE_MIN);
  const now = Date.now();
  const escalated: string[] = [];
  // Escalation recipients: admin team (first 10) — the unresponsive
  // dispatcher's own alert is closed below so the loop stops for them.
  const adminsSnap = await db.collection('admins').limit(10).get().catch(() => null);
  const adminTargets = (adminsSnap?.docs ?? [])
    .map((d) => ({ userId: d.id }))
    .filter((t) => t.userId !== decoded.uid);
  for (const a of alerts) {
    const created = (a as { createdAt?: { toMillis?: () => number } }).createdAt?.toMillis?.() ?? now;
    if (!isEscalationDue(created, now, escalateMin)) continue;
    const data = (a as { data?: Record<string, string> }).data ?? {};
    // Dedupe-guarded: one escalation per alert (salt = escalate).
    await notifyEvent({
      event: 'order.placed',
      entityId: `${data.entityId ?? (a as { id: string }).id}`,
      targets: adminTargets,
      params: { ...(data as Record<string, string | number>), escalated: 'true' },
      priority: 'urgent',
      dedupeSalt: 'escalate',
    }).catch(() => {});
    // Mark swept so the next poll doesn't re-emit (dedupe key also guards).
    await db.collection(NOTIFY_COLLECTIONS.ITEMS(decoded.uid)).doc((a as { id: string }).id).update({
      acknowledgedAt: new Date().toISOString(),
      escalatedAt: FieldValue.serverTimestamp(),
    }).catch(() => {});
    escalated.push((a as { id: string }).id);
  }

  return NextResponse.json({
    alerts: alerts.filter((a) => !escalated.includes((a as { id: string }).id)),
    escalated,
    escalateAfterMin: escalateMin,
  });
});

export const POST = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = AckSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  await db.collection(NOTIFY_COLLECTIONS.ITEMS(decoded.uid)).doc(parsed.data.notificationId).update({
    acknowledgedAt: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true });
});

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'GET, POST, OPTIONS' } });
}
