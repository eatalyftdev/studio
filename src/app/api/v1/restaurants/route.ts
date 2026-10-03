/**
 * GET /api/v1/restaurants?q=…&city=…&cuisine=…  —  Jarvis intent: LIST_RESTAURANTS
 *
 * Real implementation: open + active vendors from Firestore, filtered
 * in-memory (bounded scan, no composite index required).
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { getDb } from '@/ai/firebase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  const url = new URL(req.url);
  const q = (url.searchParams.get('q') || '').toLowerCase().trim();
  const city = (url.searchParams.get('city') || '').toLowerCase().trim();
  const cuisine = (url.searchParams.get('cuisine') || '').toLowerCase().trim();

  try {
    const db = getDb();
    if (!db) return NextResponse.json({ success: false, error: 'DB_OFFLINE' }, { status: 503 });
    const snap = await db.collection('vendors').where('isOpen', '==', true).limit(100).get();
    const items = snap.docs
      .map((d) => {
        const v = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          name: String(v.name || ''),
          address: String(v.address || ''),
          cuisine: Array.isArray(v.cuisine) ? (v.cuisine as string[]) : [],
          rating: Number(v.rating ?? 0),
          estimatedPrepTime: Number(v.estimatedPrepTime ?? 25),
          suspended: String(v.status || 'active') === 'suspended',
        };
      })
      .filter((v) => !v.suspended)
      .filter((v) => !q || v.name.toLowerCase().includes(q))
      .filter((v) => !city || v.address.toLowerCase().includes(city))
      .filter((v) => !cuisine || v.cuisine.some((c) => String(c).toLowerCase().includes(cuisine)))
      .slice(0, 30)
      .map(({ suspended: _s, ...rest }) => rest);
    return NextResponse.json({ success: true, intent: 'LIST_RESTAURANTS', restaurants: items });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'LIST_FAILED', message: (err as Error)?.message },
      { status: 500 }
    );
  }
}
