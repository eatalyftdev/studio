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

const DEFAULT_DEALS: TravelDeal[] = [
  {
    id: 'deal-douala-yaounde',
    title: 'Douala → Yaoundé Express',
    destination: 'Yaoundé',
    operator: 'Caminter',
    departure: '08:00',
    duration: '3h 30m',
    tier: 'VIP',
    priceXaf: 8500,
    seatsLeft: 12,
    imageUrl: 'https://images.unsplash.com/photo-1544620347-cd64566f35ea?w=800&q=80',
    category: 'bus',
    popular: true,
  },
  {
    id: 'deal-douala-bamenda',
    title: 'Douala → Bamenda Express',
    destination: 'Bamenda',
    operator: 'Bamenda Express',
    departure: '07:30',
    duration: '5h 00m',
    tier: 'VIP',
    priceXaf: 12000,
    seatsLeft: 8,
    imageUrl: 'https://images.unsplash.com/photo-1570937287980-d391a6747344?w=800&q=80',
    category: 'bus',
    popular: true,
  },
  {
    id: 'deal-yaounde-garoua',
    title: 'Yaoundé → Garoua Direct',
    destination: 'Garoua',
    operator: 'Northern Star',
    departure: '19:00',
    duration: '10h 30m',
    tier: 'Sleeper',
    priceXaf: 18500,
    seatsLeft: 6,
    imageUrl: 'https://images.unsplash.com/photo-1527937266395-25d74172b2f4?w=800&q=80',
    category: 'bus',
    popular: false,
  },
  {
    id: 'deal-douala-buya',
    title: 'Douala → Buvia Route',
    destination: 'Buvia',
    operator: 'South West Lines',
    departure: '06:00',
    duration: '4h 15m',
    tier: 'Standard',
    priceXaf: 9500,
    seatsLeft: 15,
    imageUrl: 'https://images.unsplash.com/photo-1533234444460-4b5b643e564c?w=800&q=80',
    category: 'bus',
    popular: false,
  },
];

export async function GET() {
  let deals: TravelDeal[] = [...DEFAULT_DEALS];
  try {
    if (isAdminConfigured()) {
      const db = getAdminFirestore();
      if (db) {
        const snap = await db.collection('travel_deals').where('isActive', '==', true).orderBy('sortOrder', 'asc').get();
        if (!snap.empty) {
          deals = snap.docs.map((d) => ({ id: d.id, ...d.data() } as TravelDeal));
        }
      }
    }
  } catch {
    // Fall back to defaults
  }
  return NextResponse.json({ deals, source: deals.length === DEFAULT_DEALS.length ? 'defaults' : 'firestore' });
}
