import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

/**
 * @fileOverview Admin Cache-Clear API
 * POST /api/admin/clear-cache
 *
 * 1. Increments the global appVersion in system/config
 * 2. Writes an audit log to admin_logs
 * 3. Emits a system_update WebSocket event to all connected clients
 *    via the WebSocket engine's internal /internal/emit endpoint
 */

export const dynamic = 'force-dynamic';

async function emitToAllClients(event: string, data: object) {
  const wsUrl = process.env.WEBSOCKET_URL || process.env.NEXT_PUBLIC_WS_URL;
  if (!wsUrl) return;
  const secret = process.env.WEBSOCKET_SECRET || 'eatalyft-ws-secret';
  try {
    await fetch(`${wsUrl}/internal/emit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-ws-secret': secret,
      },
      body: JSON.stringify({ event, data }),
    });
  } catch {
    // Non-fatal — clients will still pick up the update on next poll
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    if (!db) {
      return NextResponse.json({ success: false, message: 'Database unavailable.' }, { status: 503 });
    }

    const body = await request.json().catch(() => ({}));
    const triggeredBy: string = body.triggeredBy || 'admin';
    const note: string = body.note || '';

    // ── 1. Read + increment version ────────────────────────────────────────
    const configRef = db.doc('system/config');
    const snap = await configRef.get();
    const currentVersion: number = snap.exists ? (snap.data()?.appVersion ?? 0) : 0;
    const nextVersion = currentVersion + 1;

    await configRef.set(
      {
        appVersion: nextVersion,
        lastCacheClear: Date.now(),
        triggeredBy,
        note,
      },
      { merge: true }
    );

    // ── 2. Write audit log ─────────────────────────────────────────────────
    await db.collection('admin_logs').add({
      action: 'CACHE_CLEAR',
      version: nextVersion,
      triggeredBy,
      note,
      timestamp: FieldValue.serverTimestamp(),
    });

    // ── 3. Emit WebSocket event to all clients ─────────────────────────────
    await emitToAllClients('system_update', {
      version: nextVersion,
      triggeredBy,
      note,
      timestamp: Date.now(),
    });

    return NextResponse.json({ success: true, version: nextVersion });
  } catch (error) {
    console.error('[ClearCache] Error:', error);
    return NextResponse.json({ success: false, message: (error as Error)?.message || 'Internal error' }, { status: 500 });
  }
}
