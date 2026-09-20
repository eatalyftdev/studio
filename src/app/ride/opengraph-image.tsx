import { buildOgImage, OG_DIMENSIONS } from '@/lib/og-image';

export const runtime = 'edge';
export const alt = 'EataLyft Ride – Affordable Ride-Hailing in Cameroon';
export const size = OG_DIMENSIONS;
export const contentType = 'image/png';

export default function OgImage() {
  return buildOgImage({
    title: 'Go Anywhere in Seconds',
    tagline: 'Moto · Car · VIP',
    meta: 'Affordable rides across Bamenda, Douala, and Yaoundé — 24/7.',
  });
}