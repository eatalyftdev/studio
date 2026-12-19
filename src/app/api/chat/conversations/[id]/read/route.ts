export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { profileIdFor } from '@/lib/chat/profiles';
import { z } from 'zod';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const ReadSchema = z.object({
  messageId: z.string().uuid().optional(),
});

/**
 * POST /api/chat/conversations/[id]/read — mark read (receipt + last_read_at).
 * Body: { messageId? } — without it, marks the whole thread read.
 * Member only. 60/min/IP.
 */
export async function POST(request: NextRequest, ctx: Ctx) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/chat/read', 60, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const { id } = await ctx.params;
  const parsed = ReadSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_INPUT' }, { status: 400 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

  const mine = await profileIdFor(auth.decoded.uid);
  if (!mine) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const memberSnap = await db.collection('conversation_members').where('conversation_id', '==', id).where('profile_id', '==', mine).limit(1).get();
  if (memberSnap.empty) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const memberId = memberSnap.docs[0].id;

  if (parsed.data.messageId) {
    await db.collection('message_receipts').doc(`${parsed.data.messageId}_${mine}`).set({
      message_id: parsed.data.messageId,
      profile_id: mine,
      created_at: new Date().toISOString(),
    }, { merge: true });
  }
  await db.collection('conversation_members').doc(memberId).update({ last_read_at: new Date().toISOString() });
  return NextResponse.json({ success: true });
}
