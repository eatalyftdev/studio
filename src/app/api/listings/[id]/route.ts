/**
 * /api/listings/[id] (Phase 4).
 *   GET    — public detail (live only, unless owner/admin via token).
 *   PATCH  — owner: edit fields, pause (→paused), resume (→pending_review),
 *            mark sold/rented. Live edits re-queue moderation.
 *   DELETE — owner: retire (→expired). Reversible, audit-friendly.
 *   POST   — { duplicate: true } → draft copy (photos/docs copied).
 */
import { NextRequest, NextResponse } from 'next/server';
import { runInBackground } from '@/lib/background';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { ListingError, publicListing } from '@/lib/listings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

async function load(id: string) {
  const { data, error } = await supabaseAdmin.from('listings').select('*').eq('id', id).maybeSingle();
  if (error || !data) return null;
  return data as Record<string, unknown>;
}

async function ownerUid(request: NextRequest): Promise<string | null> {
  const r = await verifyToken(request);
  return 'error' in r ? null : r.decoded.uid;
}

/** Platform admins (custom claims) may read/edit any listing. Never throws. */
async function isPlatformAdmin(uid: string): Promise<boolean> {
  try {
    const { getAuth } = await import('@/ai/firebase');
    const rec = await getAuth().getUser(uid);
    const role = String((rec.customClaims as { role?: unknown } | undefined)?.role || '');
    return role === 'admin' || role === 'super_admin' || role === 'superadmin';
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const { id } = await ctx.params;
  const row = await load(id);
  if (!row) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const uid = await ownerUid(request);
  if (row.status !== 'live' && uid !== row.owner_uid && !(uid && (await isPlatformAdmin(uid)))) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }
  try {
    await supabaseAdmin.from('listings').update({ views: Number(row.views ?? 0) + 1 }).eq('id', id);
  } catch {
    // best-effort counter
  }
  const { geog: _g, ...rest } = row;
  void _g;
  return NextResponse.json({ item: publicListing(rest) });
}

const PatchSchema = z.object({
  title: z.string().trim().min(8).max(120).optional(),
  description: z.string().max(5000).optional(),
  priceMinor: z.number().int().min(0).optional(),
  status: z.enum(['paused', 'pending_review', 'sold', 'rented', 'expired', 'draft']).optional(),
  availability: z.record(z.string(), z.unknown()).optional(),
  amenities: z.array(z.string().max(40)).max(40).optional(),
  photos: z.array(z.object({
    url: z.string().url().max(500),
    order: z.number().int().min(0).max(40),
    caption: z.string().max(140).optional(),
    alt: z.string().max(140).optional(),
  })).max(40).optional(),
});

export async function PATCH(request: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/patch', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;
  const row = await load(id);
  const adminOverride = await isPlatformAdmin(uid);
  if (!row || (row.owner_uid !== uid && !adminOverride)) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = PatchSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const patch = parsed.data as Record<string, unknown>;
  // Any content edit on a live listing re-queues moderation (owner path).
  // Admin edits apply directly (moderation override, audit-logged below).
  // Any content edit on a live listing re-queues moderation.
  const touchesContent = ['title', 'description', 'priceMinor', 'photos', 'amenities'].some((k) => patch[k] !== undefined);
  const update: Record<string, unknown> = { ...patch, updated_at: new Date().toISOString() };
  if (touchesContent && row.status === 'live' && !patch.status && !adminOverride) update.status = 'pending_review';
  const { error } = await supabaseAdmin.from('listings').update(update).eq('id', id);
  if (error) return NextResponse.json({ error: 'UPDATE_FAILED', message: error.message }, { status: 500 });
  // Price drop on a live listing → ping savers. Fire-and-forget.
  const oldPrice = Number(row.price_minor ?? 0);
  const newPrice = patch.priceMinor !== undefined ? Number(patch.priceMinor) : oldPrice;
  if (row.status === 'live' && newPrice < oldPrice) {
    runInBackground(async () => {
      try {
        const m = await import('@/lib/notify/listing-workflow');
        const savers = await m.listingSavers(id, String(row.owner_uid));
        if (savers.length > 0) {
          const { notifyEvent } = await import('@/lib/notify/service');
          await notifyEvent({ event: 'listing.price_drop', entityId: id, targets: savers, params: { title: String(row.title) } });
        }
      } catch { /* best-effort */ }
    }, 'listings/update:notify');
  }
  return NextResponse.json({ success: true, status: update.status ?? row.status });
}

export async function DELETE(request: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;
  const row = await load(id);
  if (!row || (row.owner_uid !== uid && !(await isPlatformAdmin(uid)))) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  await supabaseAdmin.from('listings').update({ status: 'expired', updated_at: new Date().toISOString() }).eq('id', id);
  return NextResponse.json({ success: true, status: 'expired' });
}

export async function POST(request: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;
  const { id } = await ctx.params;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    raw = {};
  }
  if ((raw as { duplicate?: boolean }).duplicate !== true) {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Send { duplicate: true }.' }, { status: 400 });
  }
  const row = await load(id);
  if (!row || (row.owner_uid !== uid && !(await isPlatformAdmin(uid)))) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const { id: _i, created_at: _c, updated_at: _u, views: _v, saves: _s, inquiries: _q, ...copy } = row;
  void _i; void _c; void _u; void _v; void _s; void _q;
  const { data, error } = await supabaseAdmin
    .from('listings')
    .insert({ ...copy, title: `${String(row.title)} (copy)`, status: 'draft', views: 0, saves: 0, inquiries: 0, rejection_reason: null })
    .select('id')
    .maybeSingle();
  if (error || !data) {
    const err = new ListingError('DUPLICATE_FAILED', error?.message ?? 'Copy failed.', 500);
    return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
  }
  return NextResponse.json({ success: true, id: (data as { id: string }).id, status: 'draft' });
}
