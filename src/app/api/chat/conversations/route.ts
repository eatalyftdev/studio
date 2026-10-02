export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { profileIdFor } from '@/lib/chat/profiles';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  kind: z.enum(['direct', 'support', 'parcel', 'order', 'group']).default('direct'),
  /** Peer Firebase UID for 1:1 direct threads (deduped server-side). */
  peerUid: z.string().trim().min(1).max(128).optional(),
  subjectEntity: z.string().trim().max(128).optional(),
}).refine((v) => v.kind !== 'direct' || v.peerUid, {
  message: 'peerUid is required for direct conversations.',
});

/**
 * POST /api/chat/conversations — open (or re-open) a thread.
 * Direct 1:1 threads dedupe: the same pair always returns the same room.
 * Support threads start with the caller; staff join on first reply.
 * 20/min/IP, Firebase auth, profile-linked callers only.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/chat/conversations', 20, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'INVALID_INPUT' }, { status: 400 });
  }

  const { getAdminClient } = await import('@/lib/supabase/admin');
  const sb = getAdminClient();
  if (!sb) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const mine = await profileIdFor(auth.decoded.uid);
  if (!mine) return NextResponse.json({ error: 'PROFILE_REQUIRED' }, { status: 409 });

  try {
    if (parsed.data.kind === 'direct' && parsed.data.peerUid) {
      const peer = await profileIdFor(parsed.data.peerUid);
      if (!peer) return NextResponse.json({ error: 'PEER_NOT_FOUND' }, { status: 404 });
      if (peer === mine) return NextResponse.json({ error: 'SELF_CHAT' }, { status: 400 });
      // Existing 1:1 room? (both members, exactly 2 members, kind direct)
      const { data: mine2 } = await sb
        .from('conversation_members').select('conversation_id')
        .eq('profile_id', mine);
      const myConvos = ((mine2 ?? []) as Array<{ conversation_id: string }>).map((r) => r.conversation_id);
      if (myConvos.length > 0) {
        const { data: shared } = await sb
          .from('conversation_members').select('conversation_id')
          .eq('profile_id', peer)
          .in('conversation_id', myConvos)
          .limit(10);
        for (const row of ((shared ?? []) as Array<{ conversation_id: string }>)) {
          const { data: convo } = await sb
            .from('conversations').select('id,kind').eq('id', row.conversation_id).maybeSingle();
          if ((convo as { kind?: string } | null)?.kind !== 'direct') continue;
          const { count } = await sb
            .from('conversation_members').select('id', { count: 'exact', head: true })
            .eq('conversation_id', row.conversation_id);
          if (count === 2) return NextResponse.json({ success: true, id: row.conversation_id, deduped: true });
        }
      }
      const { data: created, error: cErr } = await sb
        .from('conversations').insert({ kind: 'direct', created_by: mine }).select('id').maybeSingle();
      if (cErr || !created) throw new Error(cErr?.message || 'Create failed');
      const cid = (created as { id: string }).id;
      await sb.from('conversation_members').insert([
        { conversation_id: cid, profile_id: mine, role: 'owner' },
        { conversation_id: cid, profile_id: peer, role: 'member' },
      ]);
      return NextResponse.json({ success: true, id: cid });
    }

    const { data: created, error: cErr } = await sb
      .from('conversations')
      .insert({ kind: parsed.data.kind, subject_entity: parsed.data.subjectEntity ?? null, created_by: mine })
      .select('id').maybeSingle();
    if (cErr || !created) throw new Error(cErr?.message || 'Create failed');
    const cid = (created as { id: string }).id;
    await sb.from('conversation_members').insert({ conversation_id: cid, profile_id: mine, role: 'owner' });
    return NextResponse.json({ success: true, id: cid });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Create failed.';
    logger.error('chat create failed', { userId: auth.decoded.uid, extra: { err: message } });
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

/**
 * GET /api/chat/conversations — my threads with last-message preview.
 */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/chat/conversations/list', 60, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;

  const { getAdminClient } = await import('@/lib/supabase/admin');
  const sb = getAdminClient();
  if (!sb) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const mine = await profileIdFor(auth.decoded.uid);
  if (!mine) return NextResponse.json({ items: [] });

  const { data: memberships } = await sb
    .from('conversation_members').select('conversation_id,last_read_at,muted')
    .eq('profile_id', mine)
    .order('conversation_id');
  const cids = ((memberships ?? []) as Array<{ conversation_id: string }>).map((m) => m.conversation_id);
  if (cids.length === 0) return NextResponse.json({ items: [] });

  const { data: convos } = await sb
    .from('conversations').select('id,kind,subject_entity,updated_at')
    .in('id', cids)
    .order('updated_at', { ascending: false })
    .limit(50);
  const items = await Promise.all(
    (((convos ?? []) as Array<Record<string, unknown>>)).map(async (c) => {
      const { data: last } = await sb
        .from('messages').select('body,created_at,sender_id')
        .eq('conversation_id', c.id)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      const lastRow = last as { body?: string; created_at?: string } | null;
      return {
        id: c.id,
        kind: c.kind,
        subjectEntity: c.subject_entity ?? null,
        updatedAt: c.updated_at,
        lastMessage: lastRow ? { preview: String(lastRow.body).slice(0, 120), createdAt: lastRow.created_at } : null,
      };
    })
  );
  return NextResponse.json({ items });
}
