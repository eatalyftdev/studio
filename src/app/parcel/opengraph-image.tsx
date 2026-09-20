import { buildOgImage, OG_DIMENSIONS } from '@/lib/og-image';

export const runtime = 'edge';
export const alt = 'EataLyft Parcel – Same-Day Delivery in Cameroon';
export const size = OG_DIMENSIONS;
export const contentType = 'image/png';

export default function OgImage() {
  return buildOgImage({
    title: 'Send Anything, Anywhere',
    tagline: 'Same-day parcels across Cameroon',
    meta: 'Tracked package delivery for individuals and businesses.',
  });
}