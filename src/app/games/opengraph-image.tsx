import { buildOgImage, OG_DIMENSIONS } from '@/lib/og-image';

export const runtime = 'edge';
export const alt = 'EataLyft Games & Rewards – Free-to-Play Loyalty in Cameroon';
export const size = OG_DIMENSIONS;
export const contentType = 'image/png';

export default function OgImage() {
  return buildOgImage({
    title: 'Games & Rewards',
    tagline: 'Points · Streaks · Service Rewards',
    meta: 'Earn rewards across your EataLyft services — no wagering.',
  });
}