/**
 * GET /api/listings/[id]/inquiries — thread access (Phase 4).
 * Listing owner sees all threads (with inquirer uids); an inquirer sees
 * only their own thread + owner contact (unmasked by participation).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/inquiries', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;

  const { data: listing } = await supabaseAdmin.from('listings').select('owner_uid').eq('id', id).maybeSingle();
  const owner = (listing as { owner_uid: string } | null)?.owner_uid;
  if (!owner) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const isOwner = owner === uid;

  let query = supabaseAdmin.from('listing_inquiries').select('*').eq('listing_id', id).order('created_at', { ascending: true }).limit(200);
  if (!isOwner) query = query.eq('user_uid', uid);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: 'THREAD_FAILED', message: error.message }, { status: 500 });

  let contact: { phone: string | null; agencyName: string | null } = { phone: null, agencyName: null };
  const threads = (data ?? []) as Array<Record<string, unknown>>;
  if (threads.length > 0) {
    try {
      const db = getAdminFirestore();
      const snap = await db?.collection('realtors').doc(owner).get();
      contact = { phone: (snap?.data()?.phone as string) ?? null, agencyName: (snap?.data()?.agencyName as string) ?? null };
    } catch {
      // masked
    }
  }
  return NextResponse.json({ items: threads, contact: threads.length > 0 ? contact : { phone: null, agencyName: null } });
}
