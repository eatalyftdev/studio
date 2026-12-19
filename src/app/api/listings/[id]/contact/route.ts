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

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DATABASE_OFFLINE' }, { status: 503 });

  const listingSnap = await db.collection('listings').doc(id).get();
  const l = listingSnap.data() as { id: string; owner_uid: string; title: string; country_code: string; status: string } | undefined;
  if (!listingSnap.exists || !l || l.status !== 'live') return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (l.owner_uid === uid) return NextResponse.json({ error: 'OWN_LISTING' }, { status: 400 });

  // Country kill-switch.
  const settingSnap = await db.collection('system').doc('app_settings').get();
  let disabled: string[] = [];
  if (settingSnap.exists) {
    try {
      disabled = JSON.parse(String((settingSnap.data() as Record<string, unknown>)?.['contact_countries_disabled'] ?? '[]')) as string[];
    } catch { /* open */ }
  }
  if (disabled.map((c) => c.toUpperCase()).includes(l.country_code.toUpperCase())) {
    return NextResponse.json({ error: 'CONTACT_DISABLED', message: 'Direct contact is disabled in this country.' }, { status: 403 });
  }

  const realtorSnap = await db.collection('realtors').doc(l.owner_uid).get();
  const rdata = (realtorSnap.data() ?? {}) as Record<string, unknown>;
  const visibility = (rdata.contactVisibility as string) === 'everyone' ? 'everyone' : (rdata.contactVisibility as string) === 'hidden' ? 'hidden' : 'inquiries';
  if (visibility === 'hidden') {
    return NextResponse.json({ error: 'CONTACT_HIDDEN', message: 'This realtor accepts inquiries only.' }, { status: 403 });
  }
  if (visibility === 'inquiries') {
    const inquirySnap = await db.collection('listing_inquiries')
      .where('listing_id', '==', id)
      .where('user_uid', '==', uid)
      .limit(1)
      .get();
    if (inquirySnap.empty) {
      return NextResponse.json({ error: 'INQUIRY_REQUIRED', message: 'Send an inquiry first to reveal contact.' }, { status: 403 });
    }
  }

  const phone = toE164(rdata.phone ?? rdata.phoneNumber);
  if (!phone) return NextResponse.json({ error: 'NO_CONTACT', message: 'Realtor has no verified phone.' }, { status: 404 });

  const kycSnap = await db.collection('kyc_profiles').where('user_uid', '==', l.owner_uid).limit(1).get();
  const verified = !kycSnap.empty && String((kycSnap.docs[0].data() as { status?: string })?.status ?? '').toUpperCase() === 'VERIFIED';

  await db.collection('listing_contact_events').add({
    listing_id: id,
    user_uid: uid,
    ip_hash: createHash('sha256').update(ip ?? 'unknown').digest('hex'),
    channel: parsed.data.channel,
    created_at: new Date().toISOString(),
  }).catch(() => {});

  return NextResponse.json({
    phone,
    whatsappUrl: buildWhatsAppUrl(phone, l.title, id),
    callUrl: buildCallUrl(phone),
    verified,
    visibility,
  });
}
