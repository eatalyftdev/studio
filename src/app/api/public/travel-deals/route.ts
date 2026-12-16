import { NextResponse } from 'next/server';
import { getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';

export const revalidate = 300;

interface TravelDeal {
  id: string;
  title: string;
  destination: string;
  operator: string;
  departure: string;
  duration: string;
  tier: string;
  priceXaf: number;
  seatsLeft: number;
  imageUrl: string;
  category: 'bus' | 'flight';
  popular: boolean;
}

export async function GET() {
  try {
    if (!isAdminConfigured()) return NextResponse.json({ deals: [], source: 'unavailable' }, { status: 503 });
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ deals: [], source: 'unavailable' }, { status: 503 });

    const snap = await db
      .collection('travel_deals')
      .where('isActive', '==', true)
      .orderBy('sortOrder', 'asc')
      .limit(12)
      .get();
    const deals = snap.docs.map((d) => ({ id: d.id, ...d.data() } as TravelDeal));
    return NextResponse.json({ deals, source: 'firestore' });
  } catch (error) {
    console.error('[api/public/travel-deals] query error:', error);
    return NextResponse.json(
      { deals: [], source: 'error', error: 'Unable to load published travel deals' },
      { status: 503 },
    );
  }
}
