import { buildOgImage, OG_DIMENSIONS } from '@/lib/og-image';

export const runtime = 'edge';
export const alt = 'EataLyft eSIM – eSIM & Data Plans for Cameroon and 190+ Countries';
export const size = OG_DIMENSIONS;
export const contentType = 'image/png';

export default function OgImage() {
  return buildOgImage({
    title: 'Connect Anywhere',
    tagline: 'eSIM & data plans for 190+ countries',
    meta: 'Instant activation — no physical SIM needed.',
  });
}