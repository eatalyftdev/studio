/**
 * Hotels server helpers (Phase 5).
 * Pricing: base price overridden by the best matching rate plan per night.
 * Availability: allotted - booked per night (rows created lazily by the
 * hold RPC). Money in integer minor units; XAF-only charging in v1.
 */
import { randomBytes } from 'node:crypto';
import { getAdminFirestore } from '@/lib/firebase-admin';

export class HotelError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'HotelError';
    this.code = code;
    this.status = status;
  }
}

export function nightsBetween(checkIn: string, checkOut: string): string[] {
  const nights: string[] = [];
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  if (!(start < end) || (end.getTime() - start.getTime()) / 86_400_000 > 60) {
    throw new HotelError('BAD_DATES', 'Invalid date range (max 60 nights).');
  }
  for (let d = new Date(start); d < end; d = new Date(d.getTime() + 86_400_000)) {
    nights.push(d.toISOString().slice(0, 10));
  }
  return nights;
}

export interface PricedRoom {
  room: Record<string, unknown>;
  nightly: Array<{ night: string; priceMinor: number }>;
  subtotalMinor: number;
  available: boolean;
  minStayOk: boolean;
}

/** Price each night (rate-plan override wins) + availability for a room. */
export async function priceRoom(
  room: Record<string, unknown>,
  nights: string[],
): Promise<PricedRoom> {
  const roomId = room.id as string;
  const base = Number(room.base_price_minor ?? 0);
  const db = getAdminFirestore();
  let plans: Array<{ start_date: string; end_date: string; price_minor: number; min_stay: number }> = [];
  let avail: Array<{ night: string; allotted: number; booked: number; closed: boolean }> = [];
  if (db) {
    const [plansSnap, availSnap] = await Promise.all([
      db.collection('hotel_rate_plans').where('room_type_id', '==', roomId).get(),
      db.collection('hotel_availability').where('room_type_id', '==', roomId).get(),
    ]);
    plans = plansSnap.docs.map((d) => d.data() as { start_date: string; end_date: string; price_minor: number; min_stay: number });
    avail = availSnap.docs
      .map((d) => d.data() as { night: string; allotted: number; booked: number; closed: boolean })
      .filter((a) => nights.includes(a.night));
  }
  const availMap = new Map(avail.map((a) => [a.night, a]));
  const totalRooms = Number(room.total_rooms ?? 1);
  let available = true;
  let minStay = 1;
  const nightly = nights.map((night) => {
    let price = base;
    for (const p of ((plans ?? []) as Array<{ start_date: string; end_date: string; price_minor: number; min_stay: number }>)) {
      if (night >= p.start_date && night <= p.end_date) {
        price = Number(p.price_minor);
        minStay = Math.max(minStay, Number(p.min_stay ?? 1));
      }
    }
    const a = availMap.get(night);
    const left = a ? a.allotted - a.booked : totalRooms;
    if (!a ? false : a.closed || left <= 0) available = false;
    return { night, priceMinor: price };
  });
  return {
    room,
    nightly,
    subtotalMinor: nightly.reduce((s, n) => s + n.priceMinor, 0),
    available,
    minStayOk: nights.length >= minStay,
  };
}

export function voucherCode(): string {
  return `EAT-${randomBytes(4).toString('hex').toUpperCase()}`;
}

export async function commissionPct(): Promise<number> {
  try {
    const db = getAdminFirestore();
    if (db) {
      const doc = await db.collection('system').doc('app_settings').get();
      if (doc.exists) {
        const d = doc.data() as Record<string, unknown>;
        const v = Number(d['hotel_commission_pct']);
        if (Number.isFinite(v) && v >= 0 && v <= 90) return v;
      }
    }
  } catch {
    // default
  }
  return 10;
}

/** Refund % for cancelling now given property policies (default curve). */
export async function refundPctFor(propertyId: string, checkIn: string): Promise<number> {
  const hoursLeft = (new Date(`${checkIn}T00:00:00Z`).getTime() - Date.now()) / 3_600_000;
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('hotel_cancellation_policies')
        .where('property_id', '==', propertyId)
        .orderBy('hours_before', 'desc')
        .get();
      const rows = snap.docs.map((d) => d.data() as { hours_before: number; refund_pct: number });
      for (const r of rows) {
        if (hoursLeft >= r.hours_before) return r.refund_pct;
      }
      if (rows.length > 0) return 0;
    }
  } catch {
    // default curve below
  }
  if (hoursLeft >= 48) return 100;
  if (hoursLeft >= 24) return 50;
  return 0;
}
