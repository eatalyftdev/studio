/**
 * Gift cards catalog — DEMO DATA.
 * -----------------------------------------------------------------------------
 * Sample inventory shown on /gift-cards while no gift-card supplier API is
 * connected. The structure mirrors what a real partner adapter will return,
 * so swapping the static array for live data requires no UI changes.
 *
 * "gradient" holds Tailwind gradient-stop classes for the card artwork and
 * must stay within the app's semantic token palette.
 * -----------------------------------------------------------------------------
 */

export type GiftCardCategory = 'Entertainment' | 'Gaming' | 'Lifestyle' | 'Shopping';

export interface GiftCardProduct {
  id: string;
  brand: string;
  category: GiftCardCategory;
  gradient: string;
  denominations: number[];
  blurb: string;
  popular?: boolean;
}

export const GIFT_CARD_CATEGORIES = [
  'All',
  'Entertainment',
  'Gaming',
  'Lifestyle',
  'Shopping',
] as const;

export const GIFT_CARD_PRODUCTS: GiftCardProduct[] = [
  {
    id: 'netflix',
    brand: 'Netflix',
    category: 'Entertainment',
    gradient: 'from-error-soft to-error',
    denominations: [1000, 2000, 5000, 10000],
    blurb: 'Movies & series for every household',
    popular: true,
  },
  {
    id: 'spotify',
    brand: 'Spotify',
    category: 'Entertainment',
    gradient: 'from-success-soft to-success',
    denominations: [1000, 2000, 5000],
    blurb: 'Music streaming without limits',
  },
  {
    id: 'steam',
    brand: 'Steam',
    category: 'Gaming',
    gradient: 'from-info-soft to-info',
    denominations: [5000, 10000, 20000, 50000],
    blurb: 'Thousands of PC games & top-ups',
    popular: true,
  },
  {
    id: 'playstation',
    brand: 'PlayStation Store',
    category: 'Gaming',
    gradient: 'from-brand-soft to-brand',
    denominations: [5000, 10000, 25000, 50000],
    blurb: 'Top up your PlayStation wallet',
  },
  {
    id: 'xbox',
    brand: 'Xbox',
    category: 'Gaming',
    gradient: 'from-success-soft to-success',
    denominations: [5000, 10000, 25000],
    blurb: 'Games and Game Pass credit',
  },
  {
    id: 'apple',
    brand: 'Apple / iTunes',
    category: 'Lifestyle',
    gradient: 'from-warning-soft to-warning',
    denominations: [5000, 10000, 25000],
    blurb: 'Apps, music and iCloud storage',
  },
  {
    id: 'googleplay',
    brand: 'Google Play',
    category: 'Lifestyle',
    gradient: 'from-brand-soft to-brand',
    denominations: [1000, 2000, 5000, 10000],
    blurb: 'Apps, games and Android credit',
    popular: true,
  },
  {
    id: 'amazon',
    brand: 'Amazon',
    category: 'Shopping',
    gradient: 'from-warning-soft to-warning',
    denominations: [10000, 25000, 50000, 100000],
    blurb: 'Shop everything under the sun',
  },
  {
    id: 'uber',
    brand: 'Uber',
    category: 'Lifestyle',
    gradient: 'from-info-soft to-info',
    denominations: [10000, 25000, 50000],
    blurb: 'Rides and food, on the go',
  },
  {
    id: 'airbnb',
    brand: 'Airbnb',
    category: 'Lifestyle',
    gradient: 'from-error-soft to-error',
    denominations: [25000, 50000, 100000],
    blurb: 'Stays anywhere in the world',
  },
];