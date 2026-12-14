import { NextResponse } from 'next/server';
import { GIFT_CARD_PRODUCTS, type GiftCardProduct } from '@/lib/catalog/gift-cards-data';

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

export async function GET() {
  const products: PublicGiftCard[] = GIFT_CARD_PRODUCTS.map((p) => ({
    id: String(p.id),
    brand: String(p.brand),
    category: p.category,
    gradient: String(p.gradient),
    denominations: p.denominations,
    blurb: String(p.blurb),
    popular: p.popular === true ? true : undefined,
    imageUrl: p.imageUrl,
    currency: 'XAF',
  }));
  return NextResponse.json({ products, source: 'catalog' });
}