import { buildOgImage, OG_DIMENSIONS } from '@/lib/og-image';

export const runtime = 'edge';
export const alt = 'EataLyft Realty – Browse Homes & Real Estate in Cameroon';
export const size = OG_DIMENSIONS;
export const contentType = 'image/png';

export default function OgImage() {
  return buildOgImage({
    title: 'Find Your Next Home',
    tagline: 'Homes · Apartments · Real Estate',
    meta: 'Browse verified properties across Cameroon.',
  });
}