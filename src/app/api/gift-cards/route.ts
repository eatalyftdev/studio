import { NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { GIFT_CARD_PRODUCTS, type GiftCardProduct } from '@/lib/catalog/gift-cards-data';

/**
 * GET /api/gift-cards — public, read-only catalog.
 *
 * Returns ACTIVE products only, with a strict field allowlist. Cost, supplier,
 * margin and internal notes must never be added to this response without a
 * review — this endpoint is unauthenticated by design (it feeds the homepage
 * carousel and the public /gift-cards page).
 *
 * Source order: Firestore `gift_cards` (isActive == true) first; the static
 * `gift-cards-data.ts` catalog when the DB is unreachable or empty, so public
 * pages never render empty and never crash. Revalidated every 5 minutes so an
 * admin edit propagates without a redeploy.
 */
export const revalidate = 300;

interface PublicGiftCard {
  id: string;
  brand: string;
  category: GiftCardProduct['category'];
  gradient: string;
  denominations: number[];
  blurb: string;
  popular?: boolean;
  imageUrl?: string;
  currency: string;
}

function toPublic(doc: Record<string, any>): PublicGiftCard {
  return {
    id: String(doc.id),
    brand: String(doc.brand ?? ''),
    category: doc.category,
    gradient: String(doc.gradient ?? ''),
    denominations: Array.isArray(doc.denominations) ? doc.denominations.filter((n: unknown) => typeof n === 'number') : [],
    blurb: String(doc.blurb ?? ''),
    popular: doc.popular === true ? true : undefined,
    imageUrl: typeof doc.imageUrl === 'string' && doc.imageUrl ? doc.imageUrl : undefined,
    currency: typeof doc.currency === 'string' && doc.currency ? doc.currency : 'XAF',
  };
}

function staticFallback(): PublicGiftCard[] {
  return GIFT_CARD_PRODUCTS.map((p) => toPublic({ ...p, currency: 'XAF' }));
}

export async function GET() {
  try {
    const db = getDb();
    if (db) {
      const snap = await db.collection('gift_cards').where('isActive', '==', true).get();
      const live = snap.docs
        .filter((d) => d.id !== '_init')
        .map((d) => toPublic({ id: d.id, ...d.data() }))
        .filter((p) => p.brand && p.denominations.length > 0);
      if (live.length > 0) {
        return NextResponse.json({ products: live, source: 'live' });
      }
    }
  } catch {
    // Fall through to the static catalog — public pages must not 500.
  }
  return NextResponse.json({ products: staticFallback(), source: 'fallback' });
}
