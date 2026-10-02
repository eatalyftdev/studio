/**
 * Admin hotels lib (Phase 5, server-only). Thin routes in
 * src/app/api/admin/hotels/{properties,bookings,payouts,reviews}/ delegate here.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { AuthContext } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';

export async function audit(actor: string, action: string, id: string | null, details: unknown): Promise<void> {
  try {
    const db = getAdminFirestore();
    if (!db) return;
    await db.collection('audit_logs').add({
      action: `hotels:${action}`, actor_id: actor, target_id: id, target_type: 'hotels',
      details: details ?? {}, created_at: new Date(),
    });
  } catch {
    // best-effort
  }
}

export function limitOf(request: NextRequest): number {
  return Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit') ?? 100), 1), 300);
}

export async function listProperties(request: NextRequest, auth: AuthContext): Promise<NextResponse> {
  const status = request.nextUrl.searchParams.get('status') || '';
  let q = supabaseAdmin.from('hotel_properties').select('*').order('updated_at', { ascending: false }).limit(limitOf(request));
  if (status) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: 'ADMIN_HOTELS_FAILED', message: error.message }, { status: 500 });
  await audit(auth.uid, 'properties:view', null, { count: (data ?? []).length });
  return NextResponse.json({ items: data ?? [] });
}

export async function listBookings(request: NextRequest, auth: AuthContext): Promise<NextResponse> {
  const p = request.nextUrl.searchParams;
  const status = p.get('status') || '';
  const property = p.get('property') || '';
  let q = supabaseAdmin.from('hotel_bookings').select('*').order('created_at', { ascending: false }).limit(limitOf(request));
  if (status) q = q.eq('status', status);
  if (property) q = q.eq('property_id', property);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: 'ADMIN_HOTELS_FAILED', message: error.message }, { status: 500 });
  await audit(auth.uid, 'bookings:view', null, { count: (data ?? []).length });
  return NextResponse.json({ items: data ?? [] });
}

export async function listPayouts(request: NextRequest, auth: AuthContext): Promise<NextResponse> {
  const status = request.nextUrl.searchParams.get('status') || '';
  let q = supabaseAdmin.from('manager_payouts').select('*').order('created_at', { ascending: false }).limit(limitOf(request));
  if (status) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: 'ADMIN_HOTELS_FAILED', message: error.message }, { status: 500 });
  const { data: settings } = await supabaseAdmin.from('app_settings').select('value').eq('key', 'hotel_commission_pct').maybeSingle();
  await audit(auth.uid, 'payouts:view', null, { count: (data ?? []).length });
  return NextResponse.json({ items: data ?? [], commissionPct: Number((settings as { value?: unknown } | null)?.value ?? 10) });
}

export async function listReviews(request: NextRequest, auth: AuthContext): Promise<NextResponse> {
  const status = request.nextUrl.searchParams.get('status') || '';
  let q = supabaseAdmin.from('hotel_reviews').select('*, hotel_properties(name)').order('created_at', { ascending: false }).limit(limitOf(request));
  if (status) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: 'ADMIN_HOTELS_FAILED', message: error.message }, { status: 500 });
  const { data: disputes } = await supabaseAdmin.from('hotel_bookings').select('id, code, status, dispute_note').eq('status', 'disputed').limit(100);
  await audit(auth.uid, 'reviews:view', null, { count: (data ?? []).length });
  return NextResponse.json({ items: data ?? [], disputes: disputes ?? [] });
}

const BodySchema = z.object({
  id: z.string().uuid().optional(),
  status: z.string().optional(),
  rejection_reason: z.string().max(500).optional(),
  action: z.enum(['pay', 'refund', 'cancel', 'dispute', 'resolve']).optional(),
  commissionPct: z.number().min(0).max(90).optional(),
  detail: z.string().max(500).optional(),
});

export type AdminBody = z.infer<typeof BodySchema>;

export function parseBody(raw: unknown): { ok: true; body: AdminBody } | { ok: false; res: NextResponse } {
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return { ok: false, res: NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 }) };
  return { ok: true, body: parsed.data };
}

export function needsPayouts(b: AdminBody): boolean {
  return b.action === 'pay' || b.action === 'refund' || b.commissionPct !== undefined;
}

export function payoutsAllowed(auth: AuthContext): boolean {
  return auth.permissions.includes('*') || auth.permissions.includes('payouts') || auth.isSuperAdmin;
}

export async function mutateProperties(auth: AuthContext, b: AdminBody): Promise<NextResponse> {
  if (!b.id || !['live', 'paused', 'rejected', 'pending_review'].includes(b.status ?? '')) {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  if (b.status === 'live') {
    // KYC required before publishing: the owning manager must be VERIFIED.
    const { data: target } = await supabaseAdmin.from('hotel_properties').select('manager_uid').eq('id', b.id).maybeSingle();
    const managerUid = (target as { manager_uid?: string } | null)?.manager_uid;
    if (!managerUid) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    const { kycTierOf } = await import('@/lib/listings');
    const { status: kyc } = await kycTierOf(managerUid);
    if (kyc !== 'VERIFIED') {
      await audit(auth.uid, 'properties:live-blocked-kyc', b.id, { managerUid, kyc });
      return NextResponse.json(
        { error: 'KYC_REQUIRED', message: 'Manager identity verification (VERIFIED) is required to publish.' },
        { status: 422 }
      );
    }
  }
  const { error } = await supabaseAdmin.from('hotel_properties').update({
    status: b.status, rejection_reason: b.status === 'rejected' ? (b.rejection_reason ?? null) : null,
    updated_at: new Date().toISOString(),
  }).eq('id', b.id);
  if (error) return NextResponse.json({ error: 'ADMIN_ACTION_FAILED', message: error.message }, { status: 500 });
  await audit(auth.uid, `properties:${b.status}`, b.id, { reason: b.rejection_reason ?? null });
  return NextResponse.json({ success: true });
}

export async function mutateBookings(auth: AuthContext, b: AdminBody): Promise<NextResponse> {
  if (!b.id || !b.action) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  if (b.action === 'cancel') {
    await supabaseAdmin.from('hotel_bookings').update({ status: 'cancelled', cancel_reason: b.detail ?? 'admin-cancelled' }).eq('id', b.id);
    await supabaseAdmin.from('manager_payouts').update({ status: 'cancelled' }).eq('booking_id', b.id);
  } else if (b.action === 'dispute') {
    await supabaseAdmin.from('hotel_bookings').update({ status: 'disputed', dispute_note: b.detail ?? '' }).eq('id', b.id);
  } else if (b.action === 'resolve') {
    await supabaseAdmin.from('hotel_bookings').update({ status: 'confirmed', dispute_note: null }).eq('id', b.id);
  } else if (b.action === 'refund') {
    const { data: booking } = await supabaseAdmin.from('hotel_bookings').select('total_minor, currency, code').eq('id', b.id).maybeSingle();
    const bk = booking as { total_minor: number; currency: string; code: string } | null;
    if (!bk) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    await supabaseAdmin.from('hotel_bookings').update({ status: 'refunded' }).eq('id', b.id);
    await supabaseAdmin.from('booking_payments').insert({ booking_id: b.id, kind: 'refund', amount_minor: bk.total_minor, currency: bk.currency, reference: bk.code });
    await supabaseAdmin.from('manager_payouts').update({ status: 'cancelled' }).eq('booking_id', b.id);
  } else {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  await audit(auth.uid, `bookings:${b.action}`, b.id, { detail: b.detail ?? null });
  return NextResponse.json({ success: true });
}

export async function mutatePayouts(auth: AuthContext, b: AdminBody): Promise<NextResponse> {
  if (b.commissionPct !== undefined) {
    const { error } = await supabaseAdmin.from('app_settings').upsert(
      { key: 'hotel_commission_pct', value: String(b.commissionPct), description: 'Platform commission % on hotel bookings' },
      { onConflict: 'key' },
    );
    if (error) return NextResponse.json({ error: 'ADMIN_ACTION_FAILED', message: error.message }, { status: 500 });
    await audit(auth.uid, 'commission:set', null, { pct: b.commissionPct });
    return NextResponse.json({ success: true });
  }
  if (!b.id || b.action !== 'pay') return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const { error } = await supabaseAdmin.from('manager_payouts').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', b.id).in('status', ['payable', 'pending']);
  if (error) return NextResponse.json({ error: 'ADMIN_ACTION_FAILED', message: error.message }, { status: 500 });
  await audit(auth.uid, 'payout:pay', b.id, {});
  return NextResponse.json({ success: true });
}

export async function mutateReviews(auth: AuthContext, b: AdminBody): Promise<NextResponse> {
  if (!b.id || !['live', 'hidden'].includes(b.status ?? '')) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const { error } = await supabaseAdmin.from('hotel_reviews').update({ status: b.status }).eq('id', b.id);
  if (error) return NextResponse.json({ error: 'ADMIN_ACTION_FAILED', message: error.message }, { status: 500 });
  await audit(auth.uid, `reviews:${b.status}`, b.id, {});
  return NextResponse.json({ success: true });
}
