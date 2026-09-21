/**
 * GET /api/realtors/[uid]/rating — realtor aggregate (Phase 4).
 * Average + count across APPROVED reviews on their listings.
 * { rated: false } until ≥1 approved review (no fake ratings).
 */
import { NextRequest, NextResponse } from 'next/server';
import { handleCors } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, ctx: { params: Promise<{ uid: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const { uid } = await ctx.params;

  const { data: listings } = await supabaseAdmin.from('listings').select('id').eq('owner_uid', uid).limit(500);
  const ids = ((listings ?? []) as Array<{ id: string }>).map((l) => l.id);
  if (ids.length === 0) return NextResponse.json({ rated: false, avg: 0, count: 0 });

  const { data: reviews, error } = await supabaseAdmin
    .from('listing_reviews')
    .select('stars')
    .in('listing_id', ids)
    .eq('status', 'approved');
  if (error) return NextResponse.json({ error: 'RATING_FAILED', message: error.message }, { status: 500 });
  const rows = (reviews ?? []) as Array<{ stars: number }>;
  if (rows.length === 0) return NextResponse.json({ rated: false, avg: 0, count: 0 });
  const sum = rows.reduce((a, r) => a + r.stars, 0);
  return NextResponse.json({ rated: true, avg: Math.round((sum / rows.length) * 100) / 100, count: rows.length });
}
