/**
 * POST /api/admin/listing-reviews { id, decision: approve|reject } (Phase 4).
 * Review moderation. Approve recomputes the listing aggregates
 * (rating_avg/rating_count over approved reviews). Permission: content.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  id: z.string().uuid(),
  decision: z.enum(['approve', 'reject']),
});

export const POST = withAdminAuth(async (request: NextRequest, _auth: AuthContext) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const { data: review } = await supabaseAdmin.from('listing_reviews').select('id, listing_id').eq('id', parsed.data.id).maybeSingle();
  if (!review) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const listingId = (review as { listing_id: string }).listing_id;

  const { error } = await supabaseAdmin
    .from('listing_reviews')
    .update({ status: parsed.data.decision === 'approve' ? 'approved' : 'rejected' })
    .eq('id', parsed.data.id);
  if (error) return NextResponse.json({ error: 'REVIEW_FAILED', message: error.message }, { status: 500 });

  // Recompute aggregates (approved only — hidden until ≥1).
  const { data: rows } = await supabaseAdmin.from('listing_reviews').select('stars').eq('listing_id', listingId).eq('status', 'approved');
  const stars = ((rows ?? []) as Array<{ stars: number }>).map((r) => r.stars);
  await supabaseAdmin.from('listings').update({
    rating_avg: stars.length > 0 ? Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 100) / 100 : 0,
    rating_count: stars.length,
  }).eq('id', listingId);

  return NextResponse.json({ success: true, decision: parsed.data.decision });
}, 'content');

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
}
