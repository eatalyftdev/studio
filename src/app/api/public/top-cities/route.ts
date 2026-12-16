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

const DEFAULT_CITIES: TopCity[] = [
  {
    id: 'douala',
    name: 'Douala',
    region: 'Littoral',
    imageUrl: 'https://images.unsplash.com/photo-1504197491865-7857e0867341?w=800&q=80',
    description: "Cameroon's economic capital and largest city, gateway to the coast.",
    popularRoutes: ['Douala → Yaoundé', 'Douala → Bamenda', 'Douala → Buvia'],
    dealsCount: 8,
  },
  {
    id: 'yaounde',
    name: 'Yaoundé',
    region: 'Centre',
    imageUrl: 'https://images.unsplash.com/photo-1497423573126-998803e03a36?w=800&q=80',
    description: 'The political capital, built on seven hills with vibrant markets.',
    popularRoutes: ['Yaoundé → Douala', 'Yaoundé → Garoua', 'Yaoundé → Ngaoundéré'],
    dealsCount: 6,
  },
  {
    id: 'bamenda',
    name: 'Bamenda',
    region: 'North-West',
    imageUrl: 'https://images.unsplash.com/photo-1474956771181-4c73c17ef81e?w=800&q=80',
    description: 'Highland city known for its cool climate and cultural festivals.',
    popularRoutes: ['Bamenda → Douala', 'Bamenda → Yaoundé', 'Bamenda → Kumbo'],
    dealsCount: 4,
  },
  {
    id: 'garoua',
    name: 'Garoua',
    region: 'North',
    imageUrl: 'https://images.unsplash.com/photo-1532266127263-3e4e31058426?w=800&q=80',
    description: 'River port city on the Benoue, gateway to the Far North.',
    popularRoutes: ['Garoua → Yaoundé', 'Garoua → Ngaoundéré', 'Garoua → Maroua'],
    dealsCount: 3,
  },
  {
    id: 'ngaoundere',
    name: 'Ngaoundéré',
    region: 'Adamawa',
    imageUrl: 'https://images.unsplash.com/photo-1541086323533-c9e9e031e830?w=800&q=80',
    description: 'Adamawa region capital with scenic highland landscapes.',
    popularRoutes: ['Ngaoundéré → Yaoundé', 'Ngaoundéré → Garoua', 'Ngaoundéré → Bertoua'],
    dealsCount: 2,
  },
];

export async function GET() {
  let cities: TopCity[] = [...DEFAULT_CITIES];
  try {
    if (isAdminConfigured()) {
      const db = getAdminFirestore();
      if (db) {
        const snap = await db.collection('top_cities').where('isActive', '==', true).orderBy('sortOrder', 'asc').get();
        if (!snap.empty) {
          cities = snap.docs.map((d) => ({ id: d.id, ...d.data() } as TopCity));
        }
      }
    }
  } catch {
    // Fall back to defaults
  }
  return NextResponse.json({ cities, source: cities.length === DEFAULT_CITIES.length ? 'defaults' : 'firestore' });
}
