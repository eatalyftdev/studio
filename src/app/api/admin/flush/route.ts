export const runtime = "nodejs";
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { requireAdmin } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const dynamic = 'force-dynamic';

const ALL_PATHS = [
  '/', '/blog', '/faq', '/about', '/services', '/privacy', '/terms',
  '/rides', '/food', '/delivery', '/travel', '/hotels', '/handyman',
  '/nanny', '/logistics', '/dashboard', '/admin',
];

const ALL_TAGS = [
  'seo-config', 'system-config', 'promotions', 'vendors', 'hotels', 'rides', 'blog',
];

async function emitToAllClients(event: string, data: object) {
  const wsUrl = process.env.WEBSOCKET_URL || process.env.NEXT_PUBLIC_WS_URL;
  if (!wsUrl) return;
  const secret = process.env.WEBSOCKET_SECRET || '';
  try {
    await fetch(`${wsUrl}/internal/emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ws-secret': secret },
      body: JSON.stringify({ event, data }),
    });
  } catch { /* Non-fatal */ }
}

export async function POST(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if ('error' in authResult) return authResult.error;

  const { uid } = authResult;

  try {
    const body = await request.json().catch(() => ({}));
    const note: string = body.note || 'Manual flush from admin panel';
    const scope: string[] = body.scope || ['all'];
    const results: Record<string, string> = {};
    const startedAt = Date.now();

    const pathsToFlush = scope.includes('all') ? ALL_PATHS : scope;
    for (const path of pathsToFlush) {
      try { revalidatePath(path); results[`path:${path}`] = 'ok'; }
      catch { results[`path:${path}`] = 'skipped'; }
    }

    for (const tag of ALL_TAGS) {
      try { revalidateTag(tag); results[`tag:${tag}`] = 'ok'; }
      catch { results[`tag:${tag}`] = 'skipped'; }
    }

    let nextVersion = 1;
    const db = getDb();
    if (db) {
      const configRef = db.doc('system/config');
      const snap = await configRef.get();
      const currentVersion: number = snap.exists ? (snap.data()?.appVersion ?? 0) : 0;
      nextVersion = currentVersion + 1;

      await configRef.set(
        { appVersion: nextVersion, lastFlush: Date.now(), lastFlushNote: note, triggeredBy: uid },
        { merge: true }
      );

      await db.collection('admin_logs').add({
        action: 'FULL_FLUSH',
        version: nextVersion,
        triggeredBy: uid,
        note,
        pathsFlushed: pathsToFlush.length,
        tagsFlushed: ALL_TAGS.length,
        durationMs: Date.now() - startedAt,
        timestamp: FieldValue.serverTimestamp(),
      });
    }

    await emitToAllClients('system_flush', { version: nextVersion, triggeredBy: uid, note, timestamp: Date.now(), pathsFlushed: pathsToFlush.length });

    logger.info('[Flush] Full cache flush completed', { route: '/api/admin/flush', userId: uid, extra: { version: nextVersion, durationMs: Date.now() - startedAt } });

    return NextResponse.json({ success: true, version: nextVersion, pathsFlushed: pathsToFlush.length, tagsFlushed: ALL_TAGS.length, durationMs: Date.now() - startedAt, results });
  } catch (error) {
    logger.error('[Flush] Flush failed', { route: '/api/admin/flush', userId: uid, extra: { error: (error as Error).message } });
    return NextResponse.json({ success: false, message: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
