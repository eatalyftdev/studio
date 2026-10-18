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

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

async function membership(sb: unknown, conversationId: string, profileId: string) {
  const { data } = await (sb as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (a: string, b: string) => { eq: (a: string, b: string) => { maybeSingle: () => Promise<{ data: unknown }> } };
      };
    };
  }).from('conversation_members').select('*').eq('conversation_id', conversationId).eq('profile_id', profileId).maybeSingle();
  return data as { profile_id: string; muted: boolean; blocked_profile_id: string | null } | null;
}

const SendSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  attachments: z.array(z.object({ url: z.string().url().max(1000), kind: z.string().max(32).optional() })).max(5).optional(),
});

/**
 * GET — last messages (member only). POST — send (member, unblocked,
 * 30/min/IP). Sends fan out to other members via notifyEvent
 * ('message.received' → inapp/webpush/expo) + Supabase Realtime (clients
 * subscribe to messages, RLS-filtered).
 */
export async function GET(request: NextRequest, ctx: Ctx) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/chat/messages/list', 60, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const { id } = await ctx.params;

  const { getAdminClient } = await import('@/lib/supabase/admin');
  const sb = getAdminClient();
  if (!sb) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const mine = await profileIdFor(auth.decoded.uid);
  if (!mine || !(await membership(sb, id, mine))) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 50) || 50, 1), 100);
  const { data } = await sb
    .from('messages').select('id,sender_id,body,attachments,edited_at,created_at')
    .eq('conversation_id', id)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit);
  return NextResponse.json({ items: (data ?? []).reverse() });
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

  const { getAdminClient } = await import('@/lib/supabase/admin');
  const sb = getAdminClient();
  if (!sb) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const mine = await profileIdFor(auth.decoded.uid);
  if (!mine || !(await membership(sb, id, mine))) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  // Block check: any other member blocking me silences delivery to them
  // (message still stored for moderation).
  const { data: roster } = await sb
    .from('conversation_members').select('profile_id,blocked_profile_id')
    .eq('conversation_id', id);
  const members = ((roster ?? []) as Array<{ profile_id: string; blocked_profile_id: string | null }>)
    .filter((m) => m.profile_id !== mine);
  const blockedBy = members.filter((m) => m.blocked_profile_id === mine).map((m) => m.profile_id);
  const recipients = members.filter((m) => m.blocked_profile_id !== mine).map((m) => m.profile_id);
  if (members.length > 0 && recipients.length === 0) {
    return NextResponse.json({ error: 'BLOCKED', message: 'You cannot message this conversation.' }, { status: 403 });
  }

  const { data: msg, error } = await sb
    .from('messages')
    .insert({ conversation_id: id, sender_id: mine, body: parsed.data.body, attachments: parsed.data.attachments ?? [] })
    .select('id,created_at')
    .maybeSingle();
  if (error || !msg) return NextResponse.json({ error: 'SEND_FAILED' }, { status: 500 });
  await sb.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', id);

  // Push fan-out to unblocked members (never blocks the 200).
  const row = msg as { id: string };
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
        entityId: row.id,
        targets,
        params: { chatId: id, preview: parsed.data.body.slice(0, 120) },
        dedupeSalt: row.id,
      });
    }, 'chat/messages:notify');
  }

  logger.info('chat message sent', { userId: auth.decoded.uid, extra: { conversation: id, blocked: blockedBy.length } });
  return NextResponse.json({ success: true, id: row.id });
}
