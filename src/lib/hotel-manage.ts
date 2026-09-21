/**
 * Hotel manager operations lib (Phase 5, server-only).
 * Caller must own a Firestore hotels/{uid} doc. All ownership checks here.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { supabaseAdmin } from '@/lib/supabase/admin';

export async function requireManager(uid: string): Promise<void> {
  const db = getAdminFirestore();
  const snap = await db?.collection('hotels').doc(uid).get().catch(() => null);
  if (!snap?.exists) throw Object.assign(new Error('NOT_MANAGER'), { status: 403 });
}

export async function ownProperty(uid: string, propertyId: string): Promise<boolean> {
  const { data } = await supabaseAdmin.from('hotel_properties').select('manager_uid').eq('id', propertyId).maybeSingle();
  return (data as { manager_uid: string } | null)?.manager_uid === uid;
}

export async function authedUid(request: NextRequest): Promise<string | NextResponse> {
  const r = await verifyToken(request);
  return 'error' in r ? r.error : r.decoded.uid;
}

export function fail(err: unknown): NextResponse {
  const status = (err as { status?: number }).status ?? 500;
  const code = status === 403 ? 'NOT_MANAGER' : 'MANAGE_FAILED';
  return NextResponse.json({ error: code, message: (err as Error)?.message }, { status });
}

export function limited(request: NextRequest, route: string): NextResponse | null {
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, route, 30, 60_000);
  return allowed ? null : rateLimitResponse(resetAt);
}

export async function readJson(request: NextRequest): Promise<{ ok: true; body: unknown } | { ok: false; res: NextResponse }> {
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return { ok: false, res: NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 }) };
  }
}

const PropertySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(3).max(120),
  property_type: z.enum(['hotel', 'guesthouse', 'motel', 'resort', 'lodge', 'apartment']).optional(),
  stars: z.number().int().min(0).max(5).optional(),
  description: z.string().max(5000).optional(),
  country_code: z.string().length(2).optional(),
  city_name: z.string().min(2).max(80).optional(),
  address: z.string().max(200).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  amenities: z.array(z.string().max(40)).max(40).optional(),
  photos: z.array(z.object({ url: z.string().url().max(500), order: z.number().int().min(0) })).max(20).optional(),
  policies: z.record(z.string(), z.unknown()).optional(),
  free_cancellation: z.boolean().optional(),
  status: z.enum(['draft', 'pending_review', 'paused']).optional(),
});

export async function saveProperty(uid: string, raw: unknown): Promise<NextResponse> {
  const parsed = PropertySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;
  if (b.id && !(await ownProperty(uid, b.id))) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const row = {
    manager_uid: uid,
    name: b.name,
    property_type: b.property_type ?? 'hotel',
    stars: b.stars ?? 3,
    description: b.description ?? '',
    country_code: (b.country_code ?? 'CM').toUpperCase(),
    city_name: b.city_name ?? '',
    address: b.address ?? '',
    lat: b.lat ?? null,
    lng: b.lng ?? null,
    amenities: b.amenities ?? [],
    photos: b.photos ?? [],
    policies: b.policies ?? {},
    free_cancellation: b.free_cancellation ?? true,
    status: b.status ?? 'draft',
    updated_at: new Date().toISOString(),
  };
  const res = b.id
    ? await supabaseAdmin.from('hotel_properties').update(row).eq('id', b.id).select('id').maybeSingle()
    : await supabaseAdmin.from('hotel_properties').insert(row).select('id').maybeSingle();
  if (res.error || !res.data) return NextResponse.json({ error: 'SAVE_FAILED', message: res.error?.message }, { status: 500 });
  return NextResponse.json({ success: true, id: (res.data as { id: string }).id });
}

const RoomSchema = z.object({
  id: z.string().uuid().optional(),
  property_id: z.string().uuid(),
  name: z.string().trim().min(2).max(80),
  capacity: z.number().int().min(1).max(16).optional(),
  beds: z.string().max(80).optional(),
  base_price_minor: z.number().int().min(0),
  currency: z.string().length(3).optional(),
  total_rooms: z.number().int().min(1).max(500).optional(),
  is_active: z.boolean().optional(),
  amenities: z.array(z.string().max(40)).max(40).optional(),
});

export async function saveRoom(uid: string, raw: unknown): Promise<NextResponse> {
  const parsed = RoomSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;
  if (!(await ownProperty(uid, b.property_id))) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (b.id) {
    const { data: existing } = await supabaseAdmin.from('hotel_room_types').select('property_id').eq('id', b.id).maybeSingle();
    if ((existing as { property_id: string } | null)?.property_id !== b.property_id) {
      return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    }
  }
  const row = {
    property_id: b.property_id,
    name: b.name,
    capacity: b.capacity ?? 2,
    beds: b.beds ?? '',
    base_price_minor: b.base_price_minor,
    currency: (b.currency ?? 'XAF').toUpperCase(),
    total_rooms: b.total_rooms ?? 1,
    is_active: b.is_active ?? true,
    amenities: b.amenities ?? [],
  };
  const res = b.id
    ? await supabaseAdmin.from('hotel_room_types').update(row).eq('id', b.id).select('id').maybeSingle()
    : await supabaseAdmin.from('hotel_room_types').insert(row).select('id').maybeSingle();
  if (res.error || !res.data) return NextResponse.json({ error: 'SAVE_FAILED', message: res.error?.message }, { status: 500 });
  return NextResponse.json({ success: true, id: (res.data as { id: string }).id });
}

const RateSchema = z.object({
  room_type_id: z.string().uuid(),
  name: z.string().max(80).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  price_minor: z.number().int().min(0),
  min_stay: z.number().int().min(1).max(60).optional(),
});

export async function saveRate(uid: string, raw: unknown): Promise<NextResponse> {
  const parsed = RateSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;
  const { data: room } = await supabaseAdmin.from('hotel_room_types').select('property_id').eq('id', b.room_type_id).maybeSingle();
  if (!room || !(await ownProperty(uid, (room as { property_id: string }).property_id))) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }
  const { error } = await supabaseAdmin.from('hotel_rate_plans').insert({
    room_type_id: b.room_type_id, name: b.name ?? 'Seasonal',
    start_date: b.start_date, end_date: b.end_date,
    price_minor: b.price_minor, min_stay: b.min_stay ?? 1,
  });
  if (error) return NextResponse.json({ error: 'SAVE_FAILED', message: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

const AvailSchema = z.object({
  room_type_id: z.string().uuid(),
  nights: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(90),
  allotted: z.number().int().min(0).max(1000).optional(),
  closed: z.boolean().optional(),
});

export async function saveAvailability(uid: string, raw: unknown): Promise<NextResponse> {
  const parsed = AvailSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;
  const { data: room } = await supabaseAdmin.from('hotel_room_types').select('property_id, total_rooms').eq('id', b.room_type_id).maybeSingle();
  const r = room as { property_id: string; total_rooms: number } | null;
  if (!r || !(await ownProperty(uid, r.property_id))) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  for (const night of b.nights) {
    const { data: existing } = await supabaseAdmin.from('hotel_availability').select('booked').eq('room_type_id', b.room_type_id).eq('night', night).maybeSingle();
    if (existing) {
      await supabaseAdmin.from('hotel_availability').update({ allotted: b.allotted ?? r.total_rooms, closed: b.closed ?? false }).eq('room_type_id', b.room_type_id).eq('night', night);
    } else {
      await supabaseAdmin.from('hotel_availability').insert({ room_type_id: b.room_type_id, night, allotted: b.allotted ?? r.total_rooms, booked: 0, closed: b.closed ?? false });
    }
  }
  return NextResponse.json({ success: true, nights: b.nights.length });
}

export async function managerBookings(uid: string, propertyId: string | null): Promise<NextResponse> {
  let propIds: string[];
  if (propertyId) {
    if (!(await ownProperty(uid, propertyId))) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    propIds = [propertyId];
  } else {
    const { data } = await supabaseAdmin.from('hotel_properties').select('id').eq('manager_uid', uid).limit(200);
    propIds = ((data ?? []) as Array<{ id: string }>).map((p) => p.id);
  }
  if (propIds.length === 0) return NextResponse.json({ items: [] });
  const { data, error } = await supabaseAdmin.from('hotel_bookings').select('*').in('property_id', propIds).order('check_in', { ascending: true }).limit(200);
  if (error) return NextResponse.json({ error: 'BOOKINGS_FAILED', message: error.message }, { status: 500 });
  return NextResponse.json({ items: data ?? [] });
}

const StaySchema = z.object({
  bookingId: z.string().uuid(),
  action: z.enum(['check_in', 'check_out', 'complete', 'cancel']),
});

export async function stayAction(uid: string, raw: unknown): Promise<NextResponse> {
  const parsed = StaySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const { data: booking } = await supabaseAdmin.from('hotel_bookings').select('id, property_id, status, total_minor').eq('id', parsed.data.bookingId).maybeSingle();
  const b = booking as { id: string; property_id: string; status: string; total_minor: number } | null;
  if (!b || !(await ownProperty(uid, b.property_id))) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const map: Record<string, { status: string; extra: Record<string, unknown> }> = {
    check_in: { status: 'checked_in', extra: { checked_in_at: new Date().toISOString() } },
    check_out: { status: 'completed', extra: { checked_out_at: new Date().toISOString(), completed_at: new Date().toISOString() } },
    complete: { status: 'completed', extra: { completed_at: new Date().toISOString() } },
    cancel: { status: 'cancelled', extra: { cancel_reason: 'manager-cancelled' } },
  };
  const next = map[parsed.data.action];
  const { error } = await supabaseAdmin.from('hotel_bookings').update({ status: next.status, ...next.extra }).eq('id', b.id);
  if (error) return NextResponse.json({ error: 'STAY_FAILED', message: error.message }, { status: 500 });
  // Check-in flips this booking's payout to payable.
  if (parsed.data.action === 'check_in') {
    await supabaseAdmin.from('manager_payouts').update({ status: 'payable' }).eq('booking_id', b.id).eq('status', 'pending');
  }
  if (parsed.data.action === 'cancel') {
    await supabaseAdmin.from('manager_payouts').update({ status: 'cancelled' }).eq('booking_id', b.id);
  }
  return NextResponse.json({ success: true, status: next.status });
}

export async function earnings(uid: string): Promise<NextResponse> {
  const { data: props } = await supabaseAdmin.from('hotel_properties').select('id').eq('manager_uid', uid);
  const ids = ((props ?? []) as Array<{ id: string }>).map((p) => p.id);
  if (ids.length === 0) return NextResponse.json({ paid: 0, payable: 0, pending: 0, payouts: [] });
  const { data } = await supabaseAdmin.from('manager_payouts').select('amount_minor, currency, status, booking_id, paid_at').in('booking_id',
    (await supabaseAdmin.from('hotel_bookings').select('id').in('property_id', ids).limit(2000)).data?.map((b: { id: string }) => b.id) ?? [],
  );
  const rows = (data ?? []) as Array<{ amount_minor: number; status: string }>;
  const sum = (s: string) => rows.filter((r) => r.status === s).reduce((a, r) => a + r.amount_minor, 0);
  return NextResponse.json({ paid: sum('paid'), payable: sum('payable'), pending: sum('pending'), payouts: data ?? [] });
}
