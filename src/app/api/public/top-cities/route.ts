import { NextResponse } from 'next/server';
import { getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';

export const revalidate = 300;

interface TopCity {
  id: string;
  name: string;
  region: string;
  imageUrl: string;
  description: string;
  popularRoutes: string[];
  dealsCount: number;
}

export async function GET() {
  try {
    if (!isAdminConfigured()) return NextResponse.json({ cities: [], source: 'unavailable' }, { status: 503 });
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ cities: [], source: 'unavailable' }, { status: 503 });

    const snap = await db
      .collection('top_cities')
      .where('isActive', '==', true)
      .orderBy('sortOrder', 'asc')
      .limit(12)
      .get();
    const cities = snap.docs.map((d) => ({ id: d.id, ...d.data() } as TopCity));
    return NextResponse.json({ cities, source: 'firestore' });
  } catch (error) {
    console.error('[api/public/top-cities] query error:', error);
    return NextResponse.json(
      { cities: [], source: 'error', error: 'Unable to load published cities' },
      { status: 503 },
    );
  }
}
