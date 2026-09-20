import { buildOgImage, OG_DIMENSIONS } from '@/lib/og-image';

export const runtime = 'edge';
export const alt = 'EataLyft Travel – Flights & Hotels from Cameroon';
export const size = OG_DIMENSIONS;
export const contentType = 'image/png';

export default function OgImage() {
  return buildOgImage({
    title: 'Travel Without Limits',
    tagline: 'Flights · Hotels · Packages',
    meta: 'Plan trips across Cameroon and beyond — all in one app.',
  });
}