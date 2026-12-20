/**
 * Hotel manager operations lib (Phase 5, server-only).
 * Caller must own a Firestore hotels/{uid} doc. All ownership checks here.
 */
import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export async function requireManager(uid: string): Promise<void> {
  const db = getAdminFirestore();
  const snap = await db?.collection('hotels').doc(uid).get().catch(() => null);
  if (!snap?.exists) throw Object.assign(new Error('NOT_MANAGER'), { status: 403 });
}

export async function ownProperty(uid: string, propertyId: string): Promise<boolean> {
  const db = getAdminFirestore();
  if (!db) return false;
  const doc = await db.collection('hotel_properties').doc(propertyId).get();
  if (!doc.exists) return false;
  return (doc.data() as { manager_uid: string }).manager_uid === uid;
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
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  const propertyId = b.id ?? randomUUID();
  await db.collection('hotel_properties').doc(propertyId).set(row, { merge: true });
  return NextResponse.json({ success: true, id: propertyId });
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
    const doc = await getAdminFirestore()?.collection('hotel_properties').doc(b.property_id).collection('rooms').doc(b.id).get();
    if ((doc?.data() as { property_id: string } | null)?.property_id !== b.property_id) {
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
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  const roomId = b.id ?? randomUUID();
  await db.collection('hotel_properties').doc(b.property_id).collection('rooms').doc(roomId).set(row, { merge: true });
  return NextResponse.json({ success: true, id: roomId });
}

const RateSchema = z.object({
  property_id: z.string().uuid(),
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
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  const roomDoc = await db.collection('hotel_properties').doc(b.property_id).collection('rooms').doc(b.room_type_id).get();
  if (!roomDoc.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const room = roomDoc.data() as { property_id: string };
  if (!(await ownProperty(uid, room.property_id))) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }
  await db.collection('hotel_properties').doc(room.property_id).collection('rooms').doc(b.room_type_id).collection('rates').add({
    room_type_id: b.room_type_id, name: b.name ?? 'Seasonal',
    start_date: b.start_date, end_date: b.end_date,
    price_minor: b.price_minor, min_stay: b.min_stay ?? 1,
    created_at: new Date().toISOString(),
  });
  return NextResponse.json({ success: true });
}

const AvailSchema = z.object({
  property_id: z.string().uuid(),
  room_type_id: z.string().uuid(),
  nights: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(90),
  allotted: z.number().int().min(0).max(1000).optional(),
  closed: z.boolean().optional(),
});

export async function saveAvailability(uid: string, raw: unknown): Promise<NextResponse> {
  const parsed = AvailSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  const roomDoc = await db.collection('hotel_properties').doc(b.property_id).collection('rooms').doc(b.room_type_id).get();
  if (!roomDoc.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const r = roomDoc.data() as { property_id: string; total_rooms: number };
  if (!(await ownProperty(uid, r.property_id))) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const batch = db.batch();
  for (const night of b.nights) {
    const availRef = db.collection('hotel_properties').doc(r.property_id).collection('rooms').doc(b.room_type_id).collection('availability').doc(night);
    batch.set(availRef, {
      room_type_id: b.room_type_id, night,
      allotted: b.allotted ?? r.total_rooms,
      booked: 0,
      closed: b.closed ?? false,
      updated_at: new Date().toISOString(),
    }, { merge: true });
  }
  await batch.commit();
  return NextResponse.json({ success: true, nights: b.nights.length });
}

export async function managerBookings(uid: string, propertyId: string | null): Promise<NextResponse> {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  let propIds: string[];
  if (propertyId) {
    if (!(await ownProperty(uid, propertyId))) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    propIds = [propertyId];
  } else {
    const snap = await db.collection('hotel_properties').where('manager_uid', '==', uid).limit(200).get();
    propIds = snap.docs.map((d) => d.id);
  }
  if (propIds.length === 0) return NextResponse.json({ items: [] });
  const snap = await db.collection('hotel_bookings').where('property_id', 'in', propIds.length > 0 ? propIds : ['__none__']).orderBy('check_in', 'asc').limit(200).get();
  return NextResponse.json({ items: snap.docs.map((d) => d.data()) });
}

const StaySchema = z.object({
  bookingId: z.string().uuid(),
  action: z.enum(['check_in', 'check_out', 'complete', 'cancel']),
});

export async function stayAction(uid: string, raw: unknown): Promise<NextResponse> {
  const parsed = StaySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  const bookingDoc = await db.collection('hotel_bookings').doc(parsed.data.bookingId).get();
  const b = bookingDoc.exists ? (bookingDoc.data() as { id: string; property_id: string; status: string; total_minor: number }) : null;
  if (!b || !(await ownProperty(uid, b.property_id))) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const map: Record<string, { status: string; extra: Record<string, unknown> }> = {
    check_in: { status: 'checked_in', extra: { checked_in_at: new Date().toISOString() } },
    check_out: { status: 'completed', extra: { checked_out_at: new Date().toISOString(), completed_at: new Date().toISOString() } },
    complete: { status: 'completed', extra: { completed_at: new Date().toISOString() } },
    cancel: { status: 'cancelled', extra: { cancel_reason: 'manager-cancelled' } },
  };
  const next = map[parsed.data.action];
  await db.collection('hotel_bookings').doc(b.id).update({ status: next.status, ...next.extra });
  // Check-in flips this booking's payout to payable.
  if (parsed.data.action === 'check_in') {
    const payoutSnap = await db.collection('manager_payouts').where('booking_id', '==', b.id).where('status', '==', 'pending').limit(1).get();
    for (const d of payoutSnap.docs) await d.ref.update({ status: 'payable' });
  }
  if (parsed.data.action === 'cancel') {
    const payoutSnap = await db.collection('manager_payouts').where('booking_id', '==', b.id).get();
    for (const d of payoutSnap.docs) await d.ref.update({ status: 'cancelled' });
  }
  return NextResponse.json({ success: true, status: next.status });
}

export async function earnings(uid: string): Promise<NextResponse> {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 500 });
  const propSnap = await db.collection('hotel_properties').where('manager_uid', '==', uid).get();
  const ids = propSnap.docs.map((d) => d.id);
  if (ids.length === 0) return NextResponse.json({ paid: 0, payable: 0, pending: 0, payouts: [] });
  const bookingSnap = await db.collection('hotel_bookings').where('property_id', 'in', ids.length > 0 ? ids : ['__none__']).limit(2000).get();
  const bookingIds = bookingSnap.docs.map((d) => d.id);
  let payoutSnap;
  if (bookingIds.length > 0) {
    payoutSnap = await db.collection('manager_payouts').where('booking_id', 'in', bookingIds.length > 0 ? bookingIds : ['__none__']).get();
  } else {
    payoutSnap = { docs: [] } as any;
  }
  const rows = payoutSnap.docs.map((d) => d.data() as { amount_minor: number; status: string });
  const sum = (s: string) => rows.filter((r) => r.status === s).reduce((a, r) => a + r.amount_minor, 0);
  return NextResponse.json({ paid: sum('paid'), payable: sum('payable'), pending: sum('pending'), payouts: rows });
}
