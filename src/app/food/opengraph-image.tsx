import { buildOgImage, OG_DIMENSIONS } from '@/lib/og-image';

export const runtime = 'edge';
export const alt = 'EataLyft Food – Restaurant & Food Delivery in Cameroon';
export const size = OG_DIMENSIONS;
export const contentType = 'image/png';

export default function OgImage() {
  return buildOgImage({
    title: 'Food Delivered Fast',
    tagline: 'Bamenda · Douala · Yaoundé',
    meta: 'Order from restaurants and local kitchens with live tracking.',
  });
}