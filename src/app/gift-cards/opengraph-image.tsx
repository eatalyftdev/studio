import { buildOgImage, OG_DIMENSIONS } from '@/lib/og-image';

export const runtime = 'edge';
export const alt = 'EataLyft Gift Cards – Netflix, Steam, Amazon & More in Cameroon';
export const size = OG_DIMENSIONS;
export const contentType = 'image/png';

export default function OgImage() {
  return buildOgImage({
    title: 'Buy Gift Cards',
    tagline: 'Netflix · Steam · Amazon · More',
    meta: 'Instant delivery, secure checkout, paid in XAF with EataPay.',
  });
}