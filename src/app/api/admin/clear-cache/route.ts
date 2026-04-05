export const runtime = "nodejs";
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { requireAdmin, getClientIp } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const dynamic = 'force-dynamic';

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
  } catch {
    /* Non-fatal — clients will still pick up the update on next poll */
  }
}

export async function POST(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if ('error' in authResult) return authResult.error;

  const { uid } = authResult;

  try {
    const db = getDb();
    if (!db) {
      return NextResponse.json({ success: false, message: 'Database unavailable.' }, { status: 503 });
    }

    const body = await request.json().catch(() => ({}));
    const triggeredBy: string = uid;
    const note: string = body.note || '';

    const configRef = db.doc('system/config');
    const snap = await configRef.get();
    const currentVersion: number = snap.exists ? (snap.data()?.appVersion ?? 0) : 0;
    const nextVersion = currentVersion + 1;

    await configRef.set({ appVersion: nextVersion, lastCacheClear: Date.now(), triggeredBy, note }, { merge: true });

    await db.collection('admin_logs').add({
      action: 'CACHE_CLEAR',
      version: nextVersion,
      triggeredBy,
      note,
      timestamp: FieldValue.serverTimestamp(),
    });

    await emitToAllClients('system_update', { version: nextVersion, triggeredBy, note, timestamp: Date.now() });

    logger.info('[ClearCache] Cache flushed', { route: '/api/admin/clear-cache', userId: uid, extra: { version: nextVersion } });
    return NextResponse.json({ success: true, version: nextVersion });
  } catch (error) {
    logger.error('[ClearCache] Error', { route: '/api/admin/clear-cache', userId: uid, extra: { error: (error as Error).message } });
    return NextResponse.json({ success: false, message: 'Internal error.' }, { status: 500 });
  }
}
