/**
 * POST /api/listings/[id]/contact { channel: whatsapp|call|reveal } (Phase 4).
 *
 * Gated realtor contact reveal:
 *  - listing must be live
 *  - admin per-country kill-switch (app_settings contact_countries_disabled)
 *  - realtor visibility (realtors/{uid}.contactVisibility: everyone|inquiries|hidden, default inquiries)
 *  - inquiries-only → caller must have an inquiry thread on this listing
 *  - E.164 numbers only; "Verified" only for KYC-VERIFIED realtors
 *  - every reveal logged (listing_contact_events, ip sha256) + rate-limited
 * Returns { phone, whatsappUrl, verified, visibility }.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { buildCallUrl, buildWhatsAppUrl, toE164 } from '@/lib/contact-links';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({ channel: z.enum(['whatsapp', 'call', 'reveal']) });

export async function POST(request: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/contact', 10, 60_000);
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
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });

  const { data: listing } = await supabaseAdmin
    .from('listings')
    .select('id, owner_uid, title, country_code, status')
    .eq('id', id)
    .maybeSingle();
  const l = listing as { id: string; owner_uid: string; title: string; country_code: string; status: string } | null;
  if (!l || l.status !== 'live') return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (l.owner_uid === uid) return NextResponse.json({ error: 'OWN_LISTING' }, { status: 400 });

  // Country kill-switch.
  const { data: setting } = await supabaseAdmin.from('app_settings').select('value').eq('key', 'contact_countries_disabled').maybeSingle();
  let disabled: string[] = [];
  try {
    disabled = JSON.parse(String((setting as { value: string } | null)?.value ?? '[]')) as string[];
  } catch { /* open */ }
  if (disabled.map((c) => c.toUpperCase()).includes(l.country_code.toUpperCase())) {
    return NextResponse.json({ error: 'CONTACT_DISABLED', message: 'Direct contact is disabled in this country.' }, { status: 403 });
  }

  const db = getAdminFirestore();
  const realtor = await db?.collection('realtors').doc(l.owner_uid).get().catch(() => null);
  const rdata = (realtor?.data() ?? {}) as Record<string, unknown>;
  const visibility = (rdata.contactVisibility as string) === 'everyone' ? 'everyone' : (rdata.contactVisibility as string) === 'hidden' ? 'hidden' : 'inquiries';
  if (visibility === 'hidden') {
    return NextResponse.json({ error: 'CONTACT_HIDDEN', message: 'This realtor accepts inquiries only.' }, { status: 403 });
  }
  if (visibility === 'inquiries') {
    const { count } = await supabaseAdmin
      .from('listing_inquiries')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', id)
      .eq('user_uid', uid);
    if (!count) {
      return NextResponse.json({ error: 'INQUIRY_REQUIRED', message: 'Send an inquiry first to reveal contact.' }, { status: 403 });
    }
  }

  const phone = toE164(rdata.phone ?? rdata.phoneNumber);
  if (!phone) return NextResponse.json({ error: 'NO_CONTACT', message: 'Realtor has no verified phone.' }, { status: 404 });

  // Verified only for KYC-VERIFIED realtors.
  const { data: kyc } = await supabaseAdmin.from('kyc_profiles').select('status').eq('user_uid', l.owner_uid).maybeSingle();
  const verified = String((kyc as { status?: string } | null)?.status ?? '').toUpperCase() === 'VERIFIED';

  // Log the reveal (analytics for the realtor; ip hashed).
  await supabaseAdmin.from('listing_contact_events').insert({
    listing_id: id,
    user_uid: uid,
    ip_hash: createHash('sha256').update(ip ?? 'unknown').digest('hex'),
    channel: parsed.data.channel,
  }).catch(() => {});

  return NextResponse.json({
    phone,
    whatsappUrl: buildWhatsAppUrl(phone, l.title, id),
    callUrl: buildCallUrl(phone),
    verified,
    visibility,
  });
}
