import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface PublicTripItem {
  id: string;
  mode: 'buses' | 'flights';
  operator: string;
  from: string;
  to: string;
  departure: string;
  duration: string;
  seatsLeft: number;
  priceXaf: number;
  tier: string;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('mode') === 'flights' ? 'flights' : 'buses';
  const qFrom = (searchParams.get('from') || '').trim().toLowerCase();
  const qTo = (searchParams.get('to') || '').trim().toLowerCase();
  const qDate = (searchParams.get('date') || '').trim();

  const results: PublicTripItem[] = [];

  try {
    if (isAdminConfigured()) {
      const db = getAdminFirestore();
      if (db) {
        const colName = mode === 'flights' ? 'flight_trips' : 'trips';
        const snap = await db.collection(colName).limit(40).get();
        snap.forEach((doc) => {
          const d = doc.data() || {};
          const status = String(d.status || 'scheduled').toLowerCase();
          if (status === 'cancelled' || status === 'completed') return;

          const from = String(d.origin || d.from || d.departureCity || '').trim();
          const to = String(d.destination || d.to || d.arrivalCity || '').trim();
          if (!from || !to) return;

          if (qFrom && !from.toLowerCase().includes(qFrom)) return;
          if (qTo && !to.toLowerCase().includes(qTo)) return;

          const depDate = String(d.date || d.departureDate || '');
          if (qDate && depDate && !depDate.startsWith(qDate)) return;

          const totalSeats = Number(d.totalSeats || d.capacity || 30);
          const bookedSeats = Array.isArray(d.bookedSeats) ? d.bookedSeats.length : Number(d.bookedCount || 0);
          const pendingSeats = Array.isArray(d.pendingSeats) ? d.pendingSeats.length : 0;
          const seatsLeft = Math.max(0, Number(d.seatsAvailable ?? totalSeats - bookedSeats - pendingSeats));

          results.push({
            id: doc.id,
            mode,
            operator: String(d.agencyName || d.operator || d.airline || 'EataLyft Partner'),
            from,
            to,
            departure: String(d.departureTime || d.time || '08:00'),
            duration: String(d.duration || (mode === 'flights' ? '50m' : '4h 30m')),
            seatsLeft,
            priceXaf: Number(d.price || d.fare || d.priceXaf || 0),
            tier: String(d.busClass || d.tier || d.cabin || 'Standard'),
          });
        });
      }
    }
  } catch (err) {
    console.error('[api/public/trips] query error:', err);
  }

  return NextResponse.json({ trips: results });
}