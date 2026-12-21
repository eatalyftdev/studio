/**
 * Manifest server helpers — Firestore reads, trip context and ticket mapping.
 * Firebase Storage/Firestore are authoritative; no Supabase dependency.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import { sniffImageType } from './logo';
import type { ManifestTicketInput } from './grouping';

export interface TripContext {
  tripId: string;
  agencyId: string;
  agencyName: string;
  agencyLogoUrl: string | null;
  origin: string;
  destination: string;
  departureAtMs: number | null;
  busId: string;
  plate: string;
  capacity: number;
  fareXaf: number | null;
  busType: string | null;
  availableSeats: number | null;
  branchId: string | null;
  terminalId: string | null;
  terminalName: string | null;
  stationId: string | null;
  stationName: string | null;
}

function msOf(v: unknown): number | null {
  if (!v) return null;
  if (typeof (v as { toDate?: unknown }).toDate === 'function') {
    try { return ((v as { toDate: () => Date }).toDate()).getTime(); } catch { return null; }
  }
  if (typeof (v as { toMillis?: unknown }).toMillis === 'function') {
    try { return ((v as { toMillis: () => number }).toMillis()); } catch { return null; }
  }
  const t = new Date(v as string).getTime();
  return Number.isFinite(t) ? t : null;
}

export function formatDouala(ms: number | null): string {
  if (!ms) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Douala',
    weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(ms));
}

export function dateISOof(ms: number | null): string {
  if (!ms) return 'na';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Douala', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}

export async function loadTripContext(tripId: string): Promise<TripContext | null> {
  const db = getAdminFirestore();
  if (!db) throw new Error('MANIFEST_DB_OFFLINE');
  const snap = await db.collection('trips').doc(tripId).get();
  if (!snap.exists) return null;
  const t = snap.data()!;
  const capacity = Number(t.totalSeats ?? t.seatCapacity ?? 0);
  let agencyName = String(t.agencyName ?? 'Agency');
  let agencyLogoUrl: string | null = null;
  try {
    if (t.agencyId) {
      const aSnap = await db.collection('agencies').doc(String(t.agencyId)).get();
      if (aSnap.exists) {
        const a = aSnap.data()!;
        agencyName = String(a.businessName ?? a.name ?? agencyName);
        const url = a.logoUrl ?? a.logo ?? a.avatarUrl ?? a.photoURL ?? a.profilePictureUrl ?? a.imageUrl;
        if (typeof url === 'string' && /^https?:\/\//i.test(url)) agencyLogoUrl = url;
      }
    }
  } catch { /* name/logo fallback stands */ }

  const availableRaw = t.availableSeats;
  const availableSeats = Number.isFinite(Number(availableRaw)) ? Number(availableRaw) : null;
  const terminalId = t.terminalId ? String(t.terminalId) : (t.stationId ? String(t.stationId) : null);
  const terminalName = t.terminalName ? String(t.terminalName) : (t.stationName ? String(t.stationName) : null);
  return {
    tripId,
    agencyId: String(t.agencyId ?? ''),
    agencyName,
    agencyLogoUrl,
    origin: String(t.origin ?? t.departureCity ?? 'Unknown'),
    destination: String(t.destination ?? t.destinationCity ?? 'Unknown'),
    departureAtMs: msOf(t.departureAt ?? t.departureDate),
    busId: String(t.busNumber ?? t.busId ?? '—'),
    plate: String(t.plateNumber ?? t.licensePlate ?? '—'),
    capacity: Number.isFinite(capacity) ? capacity : 0,
    fareXaf: Number.isFinite(Number(t.fare ?? t.price ?? t.amount)) ? Number(t.fare ?? t.price ?? t.amount) : null,
    busType: t.busType ? String(t.busType) : (t.vehicleType ? String(t.vehicleType) : null),
    availableSeats,
    branchId: t.branchId ? String(t.branchId) : null,
    terminalId,
    terminalName,
    stationId: terminalId,
    stationName: terminalName,
  };
}

export async function loadTripTickets(tripId: string): Promise<ManifestTicketInput[]> {
  const db = getAdminFirestore();
  if (!db) throw new Error('MANIFEST_DB_OFFLINE');
  const snap = await db.collection('bus').where('tripId', '==', tripId).get();
  return snap.docs.map((d) => {
    const t = d.data();
    return {
      id: d.id,
      seatNumber: String(t.seatNumber ?? ''),
      customerName: String(t.customerName ?? t.passengerName ?? 'Anonymous'),
      customerPhone: String(t.customerPhone ?? t.phone ?? t.passengerPhone ?? ''),
      ticketCode: String(t.ticketCode ?? d.id),
      paymentMethod: String(t.paymentMethod ?? 'cash'),
      amountXaf: Number(t.totalCharge ?? t.price ?? t.amount ?? 0),
      paymentStatus: String(t.paymentStatus ?? 'pending'),
      bookingStatus: t.bookingStatus ? String(t.bookingStatus) : undefined,
      status: t.status ? String(t.status) : undefined,
      subAgentId: t.sellingAgentUid ? String(t.sellingAgentUid) : (t.subAgentId ? String(t.subAgentId) : null),
      subAgentName: t.sellingAgentName ? String(t.sellingAgentName) : (t.subAgentName ? String(t.subAgentName) : null),
      bookedBy: t.bookedBy ? String(t.bookedBy) : undefined,
      bookedByRole: t.bookedByRole ? String(t.bookedByRole) : undefined,
      stationName: t.terminalName ? String(t.terminalName) : (t.stationName ? String(t.stationName) : undefined),
      agencyId: t.agencyId ? String(t.agencyId) : undefined,
      branchId: t.branchId ? String(t.branchId) : undefined,
      terminalId: t.terminalId ? String(t.terminalId) : (t.stationId ? String(t.stationId) : undefined),
    };
  });
}

/** Fetch validated PNG/JPEG agency logo bytes for the PDF header. */
export async function loadAgencyLogoBytes(url: string | null): Promise<Uint8Array | null> {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const len = Number(res.headers.get('content-length') ?? 0);
    if (len > 1_048_576) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > 1_048_576) return null;
    const kind = sniffImageType(buf);
    if (kind !== 'png' && kind !== 'jpeg') return null;
    return buf;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function manifestRef(): string {
  return `MNF-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, '0')}`;
}
