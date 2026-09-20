import { buildOgImage, OG_DIMENSIONS } from '@/lib/og-image';

export const runtime = 'edge';
export const alt = 'EataPay – Secure Mobile Money & Wallet Payments in Cameroon';
export const size = OG_DIMENSIONS;
export const contentType = 'image/png';

export default function OgImage() {
  return buildOgImage({
    title: 'Pay with EataPay',
    tagline: 'MTN MoMo · Orange Money · Wallet · XAF',
    meta: 'Secure payments and transfers powered by local gateways.',
  });
}