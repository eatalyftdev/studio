/**
 * GET  /api/notifications?limit=&cursor=  — own notifications (paged) + unread count
 * PATCH /api/notifications { ids?: string[], all?: true } — mark read (own docs only)
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { NOTIFY_COLLECTIONS } from '@/lib/notify/types';
import { logThrottled } from '@/lib/notify/log-throttle';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, withAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PatchSchema = z.object({
  ids: z.array(z.string().min(1).max(128)).max(100).optional(),
  all: z.boolean().optional(),
});

/** Warn at most once per minute per instance. */
export function logNotifGetFailureThrottled(message: unknown): boolean {
  return logThrottled('api/notifications GET', 60_000, () => {
    console.warn('[api/notifications GET] query failed:', message);
  });
}

export const GET = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/notifications', 60, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 20), 1), 50);
  try {
    let q = db.collection(NOTIFY_COLLECTIONS.ITEMS(decoded.uid)).orderBy('createdAt', 'desc').limit(limit + 1);
    const cursor = request.nextUrl.searchParams.get('cursor');
    if (cursor) {
      const cur = await db.collection(NOTIFY_COLLECTIONS.ITEMS(decoded.uid)).doc(cursor).get();
      if (cur.exists) q = q.startAfter(cur);
    }
    const snap = await q.get();
    const docs = snap.docs.slice(0, limit).map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));
    const unreadSnap = await db
      .collection(NOTIFY_COLLECTIONS.ITEMS(decoded.uid))
      .where('readAt', '==', null)
      .count()
      .get()
      .catch(() => null);
    return NextResponse.json({
      items: docs,
      unread: unreadSnap?.data().count ?? docs.filter((d) => (d as { readAt?: unknown }).readAt == null).length,
      nextCursor: snap.docs.length > limit ? snap.docs[limit - 1].id : null,
    });
  } catch (e) {
    // Structured server-side log only — never a stack trace to the client.
    // Throttled to one line per minute per instance: every open tab polls, so
    // an outage would otherwise flood the logs thousands of times an hour.
    logNotifGetFailureThrottled((e as Error)?.message);
    // Degrade to an empty, well-formed payload instead of 500: the bell must
    // never crash a page. The next poll/broadcast retries transparently.
    return NextResponse.json({ items: [], unread: 0, nextCursor: null, degraded: true });
  }
});

export const PATCH = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const now = new Date().toISOString();
  const col = db.collection(NOTIFY_COLLECTIONS.ITEMS(decoded.uid));
  try {
    if (parsed.data.all) {
      const unread = await col.where('readAt', '==', null).limit(200).get();
      const batch = db.batch();
      unread.docs.forEach((d) => batch.update(d.ref, { readAt: now }));
      await batch.commit();
      // Cross-device sync: other tabs/devices clear on next poll/broadcast.
      return NextResponse.json({ ok: true, marked: unread.size });
    }
    const ids = parsed.data.ids ?? [];
    const batch = db.batch();
    for (const id of ids) batch.update(col.doc(id), { readAt: now });
    await batch.commit();
    return NextResponse.json({ ok: true, marked: ids.length });
  } catch (e) {
    // Never surface a 500 to the bell — mark-read is best-effort. The client
    // keeps its optimistic state and the next poll re-syncs from the server.
    console.error('[api/notifications PATCH] mark-read failed:', (e as Error)?.message);
    return NextResponse.json({ ok: false, marked: 0, degraded: true }, { status: 200 });
  }
});

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'GET, PATCH, OPTIONS' } });
}
