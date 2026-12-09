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
  imageUrl?: string;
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
    imageUrl: 'https://cdn.simpleicons.org/netflix/E50914/ffffff',
  },
  {
    id: 'spotify',
    brand: 'Spotify',
    category: 'Entertainment',
    gradient: 'from-success-soft to-success',
    denominations: [1000, 2000, 5000],
    blurb: 'Music streaming without limits',
    imageUrl: 'https://cdn.simpleicons.org/spotify/1DB954/ffffff',
  },
  {
    id: 'steam',
    brand: 'Steam',
    category: 'Gaming',
    gradient: 'from-info-soft to-info',
    denominations: [5000, 10000, 20000, 50000],
    blurb: 'Thousands of PC games & top-ups',
    popular: true,
    imageUrl: 'https://cdn.simpleicons.org/steam/1B2838/ffffff',
  },
  {
    id: 'playstation',
    brand: 'PlayStation Store',
    category: 'Gaming',
    gradient: 'from-brand-soft to-brand',
    denominations: [5000, 10000, 25000, 50000],
    blurb: 'Top up your PlayStation wallet',
    imageUrl: 'https://cdn.simpleicons.org/playstation/0070D1/ffffff',
  },
  {
    id: 'xbox',
    brand: 'Xbox',
    category: 'Gaming',
    gradient: 'from-success-soft to-success',
    denominations: [5000, 10000, 25000],
    blurb: 'Games and Game Pass credit',
    imageUrl: 'https://cdn.simpleicons.org/xbox/107C10/ffffff',
  },
  {
    id: 'apple',
    brand: 'Apple / iTunes',
    category: 'Lifestyle',
    gradient: 'from-warning-soft to-warning',
    denominations: [5000, 10000, 25000],
    blurb: 'Apps, music and iCloud storage',
    imageUrl: 'https://cdn.simpleicons.org/apple/000000/ffffff',
  },
  {
    id: 'googleplay',
    brand: 'Google Play',
    category: 'Lifestyle',
    gradient: 'from-brand-soft to-brand',
    denominations: [1000, 2000, 5000, 10000],
    blurb: 'Apps, games and Android credit',
    popular: true,
    imageUrl: 'https://cdn.simpleicons.org/googleplay/414141/ffffff',
  },
  {
    id: 'amazon',
    brand: 'Amazon',
    category: 'Shopping',
    gradient: 'from-warning-soft to-warning',
    denominations: [10000, 25000, 50000, 100000],
    blurb: 'Shop everything under the sun',
    imageUrl: 'https://cdn.simpleicons.org/amazon/FF9900/ffffff',
  },
  {
    id: 'uber',
    brand: 'Uber',
    category: 'Lifestyle',
    gradient: 'from-info-soft to-info',
    denominations: [10000, 25000, 50000],
    blurb: 'Rides and food, on the go',
    imageUrl: 'https://cdn.simpleicons.org/uber/000000/ffffff',
  },
  {
    id: 'airbnb',
    brand: 'Airbnb',
    category: 'Lifestyle',
    gradient: 'from-error-soft to-error',
    denominations: [25000, 50000, 100000],
    blurb: 'Stays anywhere in the world',
    imageUrl: 'https://cdn.simpleicons.org/airbnb/FF5A5F/ffffff',
  },
];