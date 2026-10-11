'use client';

import * as React from 'react';
import { GIFT_CARD_PRODUCTS, type GiftCardProduct } from '@/lib/catalog/gift-cards-data';

/**
 * Live gift-card catalog with a static fallback.
 *
 * Fetches the admin-managed catalog from GET /api/gift-cards (active only,
 * public fields). While loading — or if the endpoint is unreachable — the
 * static `gift-cards-data.ts` catalog renders instead, so the homepage
 * carousel and /gift-cards never flash empty and never crash. `source` tells
 * callers which one is on screen (useful for a "live prices" affordance, and
 * for tests).
 */
export interface GiftCard extends GiftCardProduct {
  imageUrl?: string;
  currency: string;
}

const FALLBACK: GiftCard[] = GIFT_CARD_PRODUCTS.map((p) => ({ ...p, currency: 'XAF' }));

export function useGiftCards(): { products: GiftCard[]; source: 'live' | 'fallback'; loading: boolean } {
  const [products, setProducts] = React.useState<GiftCard[]>(FALLBACK);
  const [source, setSource] = React.useState<'live' | 'fallback'>('fallback');
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/gift-cards', { cache: 'no-store' });
        if (!res.ok) return;
        const body = await res.json().catch(() => null);
        const list = Array.isArray(body?.products) ? body.products : [];
        if (!cancelled && list.length > 0) {
          setProducts(list);
          setSource('live');
        }
      } catch {
        // Offline / DB down — the static fallback is already on screen.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return { products, source, loading };
}
