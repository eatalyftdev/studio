/**
 * Hotels server helpers (Phase 5).
 * Pricing: base price overridden by the best matching rate plan per night.
 * Availability: allotted - booked per night (rows created lazily by the
 * hold RPC). Money in integer minor units; XAF-only charging in v1.
 */
import { randomBytes } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';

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
  const [{ data: plans }, { data: avail }] = await Promise.all([
    supabaseAdmin.from('hotel_rate_plans').select('start_date, end_date, price_minor, min_stay').eq('room_type_id', roomId),
    supabaseAdmin.from('hotel_availability').select('night, allotted, booked, closed').eq('room_type_id', roomId).in('night', nights),
  ]);
  const availMap = new Map(((avail ?? []) as Array<{ night: string; allotted: number; booked: number; closed: boolean }>).map((a) => [a.night, a]));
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
    const { data } = await supabaseAdmin.from('app_settings').select('value').eq('key', 'hotel_commission_pct').maybeSingle();
    const v = Number((data as { value?: unknown } | null)?.value);
    if (Number.isFinite(v) && v >= 0 && v <= 90) return v;
  } catch {
    // default
  }
  return 10;
}

/** Refund % for cancelling now given property policies (default curve). */
export async function refundPctFor(propertyId: string, checkIn: string): Promise<number> {
  const hoursLeft = (new Date(`${checkIn}T00:00:00Z`).getTime() - Date.now()) / 3_600_000;
  try {
    const { data } = await supabaseAdmin.from('hotel_cancellation_policies').select('hours_before, refund_pct').eq('property_id', propertyId).order('hours_before', { ascending: false });
    const rows = (data ?? []) as Array<{ hours_before: number; refund_pct: number }>;
    for (const r of rows) {
      if (hoursLeft >= r.hours_before) return r.refund_pct;
    }
    if (rows.length > 0) return 0;
  } catch {
    // default curve below
  }
  if (hoursLeft >= 48) return 100;
  if (hoursLeft >= 24) return 50;
  return 0;
}
