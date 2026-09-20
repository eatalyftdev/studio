import { buildOgImage, OG_DIMENSIONS } from '@/lib/og-image';

export const runtime = 'edge';
export const alt = 'EataLyft Hotels – Book the Best Stays in Cameroon';
export const size = OG_DIMENSIONS;
export const contentType = 'image/png';

export default function OgImage() {
  return buildOgImage({
    title: 'Your Next Stay, Sorted',
    tagline: 'Hotels · Guesthouses · Lodges',
    meta: 'Verified properties across Cameroon with instant confirmation.',
  });
}