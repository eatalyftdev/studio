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

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const ReportSchema = z.object({
  reportedUid: z.string().trim().max(128).optional(),
  reason: z.string().trim().min(3).max(500),
  block: z.boolean().default(false),
});

/**
 * POST /api/chat/conversations/[id]/report — file a report; optionally block
 * the reported profile in this conversation (stops their delivery to you).
 * Member only. 10/min/IP.
 */
export async function POST(request: NextRequest, ctx: Ctx) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/chat/report', 10, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const { id } = await ctx.params;
  const parsed = ReportSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'INVALID_INPUT' }, { status: 400 });
  }

  const { getAdminClient } = await import('@/lib/supabase/admin');
  const sb = getAdminClient();
  if (!sb) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  const mine = await profileIdFor(auth.decoded.uid);
  if (!mine) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const { data: member } = await sb
    .from('conversation_members').select('id').eq('conversation_id', id).eq('profile_id', mine).maybeSingle();
  if (!member) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  let reportedId: string | null = null;
  if (parsed.data.reportedUid) {
    reportedId = await profileIdFor(parsed.data.reportedUid);
    if (!reportedId) return NextResponse.json({ error: 'REPORTED_NOT_FOUND' }, { status: 404 });
  }
  const { error } = await sb.from('conversation_reports').insert({
    conversation_id: id,
    reporter_id: mine,
    reported_id: reportedId,
    reason: parsed.data.reason,
  });
  if (error) return NextResponse.json({ error: 'REPORT_FAILED' }, { status: 500 });

  if (parsed.data.block && reportedId) {
    await sb.from('conversation_members')
      .update({ blocked_profile_id: reportedId })
      .eq('conversation_id', id).eq('profile_id', mine);
  }
  return NextResponse.json({ success: true, blocked: parsed.data.block && !!reportedId });
}
