import { buildOgImage, OG_DIMENSIONS } from '@/lib/og-image';

export const runtime = 'edge';
export const alt = 'EataLyft – Ride-Hailing, Food & Delivery in Cameroon';
export const size = OG_DIMENSIONS;
export const contentType = 'image/png';

export default function OgImage() {
  return buildOgImage({
    title: 'Cameroon’s Super App',
    tagline: 'Ride · Food · Parcel · Bus · Handyman · Nanny · Hotels',
    meta: 'Book buses, order food, send parcels, and pay securely in XAF — all in one app.',
  });
}