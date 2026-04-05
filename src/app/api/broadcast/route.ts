import { NextRequest, NextResponse } from 'next/server';
import { getDb, getMessaging } from '@/ai/firebase';

/**
 * @fileOverview EataLyft Horizon — Broadcast Push API
 * Sends FCM push notifications to all FCM-registered devices for the
 * requested audience and simultaneously emits a WebSocket event to all
 * currently-online users through the WebSocket engine's internal endpoint.
 *
 * POST /api/broadcast
 * Body: { title, body, targetAudience, deepLink?, data? }
 */

const AUDIENCE_COLLECTIONS: Record<string, string[]> = {
  all:       ['users', 'drivers', 'agents', 'vendors', 'handymen', 'nannies', 'agencies', 'admins'],
  riders:    ['users'],
  drivers:   ['drivers'],
  agents:    ['agents'],
  vendors:   ['vendors'],
  handymen:  ['handymen'],
  nannies:   ['nannies'],
  agencies:  ['agencies'],
  admins:    ['admins'],
};

import { extractTokens, sendToMultipleTokens } from '@/ai/notifications';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';


async function fetchTokens(collections: string[]): Promise<string[]> {
  const db = getDb();
  if (!db) return [];

  const tokensSet = new Set<string>();
  for (const col of collections) {
    try {
      // We fetch all records in the collection and filter in memory.
      // For large-scale broadcasts, this might need optimization (e.g. searching only where 'lastSeen' is recent).
      const snap = await db.collection(col).get();
      snap.forEach((doc) => {
        const docTokens = extractTokens(doc.data());
        docTokens.forEach(t => tokensSet.add(t));
      });
    } catch (err) {
      console.warn(`[EataBroadcast] Error fetching from ${col}:`, err);
    }
  }
  return Array.from(tokensSet);
}

async function sendFCMBatch(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, string>
): Promise<{ success: number; failure: number }> {
  const messaging = getMessaging();
  if (!messaging || tokens.length === 0) return { success: 0, failure: 0 };

  let success = 0;
  let failure = 0;
  const BATCH = 500; // FCM multicast max

  for (let i = 0; i < tokens.length; i += BATCH) {
    const chunk = tokens.slice(i, i + BATCH);
    try {
      const res = await messaging.sendEachForMulticast({
        tokens: chunk,
        notification: { title, body },
        data,
        android: {
          priority: 'high',
          notification: { sound: 'default', clickAction: 'FLUTTER_NOTIFICATION_CLICK' },
        },
        apns: {
          payload: { aps: { sound: 'default', 'content-available': 1 } },
        },
      });
      success += res.successCount;
      failure += res.failureCount;
    } catch (err) {
      failure += chunk.length;
    }
  }
  return { success, failure };
}

async function emitWebSocket(event: string, payload: any, room?: string | null): Promise<boolean> {
  const wsUrl = process.env.NEXT_PUBLIC_WS_URL || process.env.WS_INTERNAL_URL || 'http://localhost:3001';
  const secret = process.env.WEBSOCKET_SECRET || '';
  try {
    const res = await fetch(`${wsUrl}/internal/emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ws-secret': secret },
      body: JSON.stringify({ event, data: payload, ...(room ? { room } : {}) }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  // ── Auth guard: admins only ───────────────────────────────────────────────
  const { requireAdmin, serverRateLimit, getClientIp } = await import('@/lib/api-auth');
  const ip = getClientIp(req);
  const rl = serverRateLimit(ip, '/api/broadcast', 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'RATE_LIMITED', message: 'Too many requests.' }, { status: 429 });
  }
  const authResult = await requireAdmin(req);
  if ('error' in authResult) return authResult.error;

  try {
    const body = await req.json();
    const {
      title,
      body: message,
      targetAudience = 'all',
      deepLink = null,
      data: extraData = {},
    } = body;

    if (!title || !message) {
      return NextResponse.json({ error: 'title and body are required' }, { status: 400 });
    }

    const collections = AUDIENCE_COLLECTIONS[targetAudience] ?? AUDIENCE_COLLECTIONS.all;

    // 1. Collect all FCM tokens for the audience
    const tokens = await fetchTokens(collections);

    // 2. Build FCM data payload — all values must be strings
    const fcmData: Record<string, string> = {
      type: 'broadcast',
      targetAudience,
      ...(deepLink ? { url: deepLink } : {}),
      ...Object.fromEntries(
        Object.entries(extraData).map(([k, v]) => [k, String(v)])
      ),
    };

    // 3. Send FCM in batches
    const { success: fcmSuccess, failure: fcmFailure } = await sendFCMBatch(tokens, title, message, fcmData);

    // 4. Emit WebSocket event so online users get it instantly without waiting for FCM
    // Map broadcast audience to WebSocket room names (matching socket.join(role) in websocket.ts)
    const AUDIENCE_TO_ROOM: Record<string, string | null> = {
      all:      null,
      riders:   'user',
      drivers:  'driver',
      agents:   'agent',
      vendors:  'vendor',
      handymen: 'handyman',
      nannies:  'nanny',
      agencies: 'agency',
      admins:   'admin',
    };
    const wsPayload = { title, body: message, url: deepLink, data: fcmData, timestamp: Date.now() };
    const wsRoom = AUDIENCE_TO_ROOM[targetAudience] ?? null;
    let wsEmitted = false;
    wsEmitted = await emitWebSocket('notification', wsPayload, wsRoom);

    // 5. Persist result to Firestore
    const db = getDb();
    if (db) {
      try {
        await db.collection('broadcast_notifications').add({
          title,
          body: message,
          targetAudience,
          deepLink: deepLink || null,
          data: extraData,
          tokensFound: tokens.length,
          fcmSuccess,
          fcmFailure,
          wsEmitted,
          createdAt: new Date(),
          sentBy: 'System Admin',
        });
      } catch {
        // Non-fatal
      }
    }

    return NextResponse.json({
      ok: true,
      tokensFound: tokens.length,
      fcmSuccess,
      fcmFailure,
      wsEmitted,
    });
  } catch (err: any) {
    const { logger } = await import('@/lib/server-logger');
    logger.error('[Broadcast API] Error', { route: '/api/broadcast', extra: { error: (err as Error).message } });
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
