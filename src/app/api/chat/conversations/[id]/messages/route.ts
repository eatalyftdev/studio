export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { firebaseUidsFor, profileIdFor } from '@/lib/chat/profiles';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const SendSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  attachments: z.array(z.object({ url: z.string().url().max(1000), kind: z.string().max(32).optional() })).max(5).optional(),
});

/**
 * GET — last messages (member only). POST — send (member, unblocked,
 * 30/min/IP). Sends fan out to other members via notifyEvent
 * ('message.received' → inapp/webpush/expo).
 */
export async function GET(request: NextRequest, ctx: Ctx) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/chat/messages/list', 60, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const { id } = await ctx.params;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const mine = await profileIdFor(auth.decoded.uid);
  if (!mine) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const memberSnap = await db.collection('conversation_members').where('conversation_id', '==', id).where('profile_id', '==', mine).limit(1).get();
  if (memberSnap.empty) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 50) || 50, 1), 100);
  const snap = await db.collection('messages')
    .where('conversation_id', '==', id)
    .where('deleted_at', '==', null)
    .orderBy('created_at', 'desc')
    .limit(limit)
    .get();
  return NextResponse.json({ items: snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse() });
}

export async function POST(request: NextRequest, ctx: Ctx) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/chat/messages/send', 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const { id } = await ctx.params;

  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = SendSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'INVALID_INPUT' }, { status: 400 });
  }

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const mine = await profileIdFor(auth.decoded.uid);
  if (!mine) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const memberSnap = await db.collection('conversation_members').where('conversation_id', '==', id).where('profile_id', '==', mine).limit(1).get();
  if (memberSnap.empty) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const rosterSnap = await db.collection('conversation_members').where('conversation_id', '==', id).get();
  const members = rosterSnap.docs.map((d) => d.data() as { profile_id: string; blocked_profile_id: string | null })
    .filter((m) => m.profile_id !== mine);
  const blockedBy = members.filter((m) => m.blocked_profile_id === mine).map((m) => m.profile_id);
  const recipients = members.filter((m) => m.blocked_profile_id !== mine).map((m) => m.profile_id);
  if (members.length > 0 && recipients.length === 0) {
    return NextResponse.json({ error: 'BLOCKED', message: 'You cannot message this conversation.' }, { status: 403 });
  }

  const msgRef = await db.collection('messages').add({
    conversation_id: id,
    sender_id: mine,
    body: parsed.data.body,
    attachments: parsed.data.attachments ?? [],
    created_at: new Date().toISOString(),
  });
  await db.collection('conversations').doc(id).update({ updated_at: new Date().toISOString() });

  const row = msgRef.id;
  const uidMap = await firebaseUidsFor(recipients);
  const targets = recipients
    .map((pid) => uidMap.get(pid))
    .filter((v): v is string => !!v)
    .map((userId) => ({ userId }));
  if (targets.length > 0) {
    runInBackground(async () => {
      const m = await import('@/lib/notify/service');
      await m.notifyEvent({
        event: 'message.received',
        entityId: row,
        targets,
        params: { chatId: id, preview: parsed.data.body.slice(0, 120) },
        dedupeSalt: row,
      });
    }, 'chat/messages:notify');
  }

  logger.info('chat message sent', { userId: auth.decoded.uid, extra: { conversation: id, blocked: blockedBy.length } });
  return NextResponse.json({ success: true, id: row });
}
