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
import { getAdminFirestore } from '@/lib/firebase-admin';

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

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const mine = await profileIdFor(auth.decoded.uid);
  if (!mine) return NextResponse.json({ error: 'PROFILE_REQUIRED' }, { status: 409 });

  try {
    if (parsed.data.kind === 'direct' && parsed.data.peerUid) {
      const peer = await profileIdFor(parsed.data.peerUid);
      if (!peer) return NextResponse.json({ error: 'PEER_NOT_FOUND' }, { status: 404 });
      if (peer === mine) return NextResponse.json({ error: 'SELF_CHAT' }, { status: 400 });

      // Existing 1:1 room? (both members, exactly 2 members, kind direct)
      const myMembsSnap = await db.collection('conversation_members').where('profile_id', '==', mine).get();
      const myConvos = myMembsSnap.docs.map((d) => d.data() as { conversation_id: string }).map((r) => r.conversation_id);
      if (myConvos.length > 0) {
        const sharedSnap = await db.collection('conversation_members').where('profile_id', '==', peer).where('conversation_id', 'in', myConvos.slice(0, 10)).get();
        for (const doc of sharedSnap.docs) {
          const cid = doc.data().conversation_id as string;
          const convoSnap = await db.collection('conversations').doc(cid).get();
          if ((convoSnap.data() as { kind?: string } | undefined)?.kind !== 'direct') continue;
          const countSnap = await db.collection('conversation_members').where('conversation_id', '==', cid).count().get();
          if (countSnap.data().count === 2) return NextResponse.json({ success: true, id: cid, deduped: true });
        }
      }
      const convoRef = await db.collection('conversations').add({ kind: 'direct', created_by: mine, created_at: new Date().toISOString() });
      const cid = convoRef.id;
      await db.collection('conversation_members').doc(`${cid}_${mine}`).set({ conversation_id: cid, profile_id: mine, role: 'owner', joined_at: new Date().toISOString() });
      await db.collection('conversation_members').doc(`${cid}_${peer}`).set({ conversation_id: cid, profile_id: peer, role: 'member', joined_at: new Date().toISOString() });
      return NextResponse.json({ success: true, id: cid });
    }

    const convoRef = await db.collection('conversations').add({
      kind: parsed.data.kind,
      subject_entity: parsed.data.subjectEntity ?? null,
      created_by: mine,
      created_at: new Date().toISOString(),
    });
    const cid = convoRef.id;
    await db.collection('conversation_members').doc(`${cid}_${mine}`).set({ conversation_id: cid, profile_id: mine, role: 'owner', joined_at: new Date().toISOString() });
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

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ items: [] });
  const mine = await profileIdFor(auth.decoded.uid);
  if (!mine) return NextResponse.json({ items: [] });

  const membershipsSnap = await db.collection('conversation_members').where('profile_id', '==', mine).orderBy('conversation_id').get();
  const cids = membershipsSnap.docs.map((d) => (d.data() as { conversation_id: string }).conversation_id);
  if (cids.length === 0) return NextResponse.json({ items: [] });

  const convosSnap = await db.collection('conversations').where('__name__', 'in', cids.slice(0, 50)).orderBy('updated_at', 'desc').get();
  const items = await Promise.all(
    convosSnap.docs.map(async (c) => {
      const lastSnap = await db.collection('messages').where('conversation_id', '==', c.id).where('deleted_at', '==', null).orderBy('created_at', 'desc').limit(1).get();
      const lastRow = lastSnap.empty ? null : lastSnap.docs[0].data() as { body?: string; created_at?: string };
      return {
        id: c.id,
        kind: (c.data() as Record<string, unknown>).kind,
        subjectEntity: (c.data() as Record<string, unknown>).subject_entity ?? null,
        updatedAt: (c.data() as Record<string, unknown>).updated_at,
        lastMessage: lastRow ? { preview: String(lastRow.body).slice(0, 120), createdAt: lastRow.created_at } : null,
      };
    })
  );
  return NextResponse.json({ items });
}
