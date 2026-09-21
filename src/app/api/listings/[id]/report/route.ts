/**
 * POST /api/listings/[id]/report — report a listing (abuse queue).
 * Any signed-in user, rate-limited.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ReportSchema = z.object({
  reason: z.string().min(1).max(80),
  detail: z.string().max(1000).optional(),
});

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/report', 20, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = ReportSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const { data: live } = await supabaseAdmin.from('listings').select('id').eq('id', id).eq('status', 'live').maybeSingle();
  if (!live) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const { error } = await supabaseAdmin.from('listing_reports').insert({
    listing_id: id,
    reporter_uid: uid,
    reason: parsed.data.reason,
    detail: parsed.data.detail ?? '',
  });
  if (error) return NextResponse.json({ error: 'REPORT_FAILED', message: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
