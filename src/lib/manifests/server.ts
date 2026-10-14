/**
 * Manifest server helpers — Firestore reads, trip context, ticket mapping.
 * Authorization lives in policy.ts; storage writes go through supabase.ts
 * (service role). No payment logic here.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import type { ManifestTicketInput } from './grouping';

export interface TripContext {
  tripId: string;
  agencyId: string;
  agencyName: string;
  origin: string;
  destination: string;
  departureAtMs: number | null;
  busId: string;
  plate: string;
  capacity: number;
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
  const capacity = Number(t.totalSeats ?? 0);
  let agencyName = String(t.agencyName ?? 'Agency');
  try {
    if (t.agencyId) {
      const aSnap = await db.collection('agencies').doc(String(t.agencyId)).get();
      if (aSnap.exists) {
        const a = aSnap.data()!;
        agencyName = String(a.businessName ?? a.name ?? agencyName);
      }
    }
  } catch { /* name fallback stands */ }
  return {
    tripId,
    agencyId: String(t.agencyId ?? ''),
    agencyName,
    origin: String(t.origin ?? 'Unknown'),
    destination: String(t.destination ?? 'Unknown'),
    departureAtMs: msOf(t.departureAt ?? t.departureDate),
    busId: String(t.busNumber ?? '—'),
    plate: String(t.plateNumber ?? t.licensePlate ?? '—'),
    capacity: Number.isFinite(capacity) ? capacity : 0,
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
      customerName: String(t.customerName ?? 'Anonymous'),
      customerPhone: String(t.customerPhone ?? t.phone ?? ''),
      ticketCode: String(t.ticketCode ?? d.id),
      paymentMethod: String(t.paymentMethod ?? 'cash'),
      amountXaf: Number(t.totalCharge ?? t.price ?? t.amount ?? 0),
      paymentStatus: String(t.paymentStatus ?? 'pending'),
      bookingStatus: t.bookingStatus ? String(t.bookingStatus) : undefined,
      status: t.status ? String(t.status) : undefined,
      subAgentId: t.subAgentId ? String(t.subAgentId) : null,
      subAgentName: t.subAgentName ? String(t.subAgentName) : null,
      bookedBy: t.bookedBy ? String(t.bookedBy) : undefined,
      bookedByRole: t.bookedByRole ? String(t.bookedByRole) : undefined,
      stationName: t.stationName ? String(t.stationName) : undefined,
      agencyId: t.agencyId ? String(t.agencyId) : undefined,
    };
  });
}

/** Short opaque reference id for server errors (PII-free). */
export function manifestRef(): string {
  return `MNF-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, '0')}`;
}
