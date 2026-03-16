import { MetadataRoute } from 'next';
import { getDb } from '@/ai/firebase';

/**
 * @fileOverview Universal EataLyft PWA Manifest.
 *
 * Icons strategy:
 *  - Always uses the static local icons (/icons/icon-192x192.png and
 *    /icons/icon-512x512.png) whose pixel dimensions exactly match the
 *    declared sizes — this satisfies PWA validators and Lighthouse.
 *  - If Firestore has a branded logoUrl it is added as an EXTRA icon entry
 *    (purpose: "any") so the brand logo still shows on devices that support
 *    multiple icon candidates.
 *
 * Dynamic fields (name, short_name, description, theme_color) are still
 * pulled from Firestore so admins can rebrand without a redeploy.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  let seoData: any = {};

  try {
    const db = getDb();
    if (db) {
      const snap = await db.doc('system/settings/seo/config').get();
      if (snap.exists) {
        seoData = snap.data();
      }
    }
  } catch {
    console.warn('[Manifest Engine] Registry latent, using fallback nodes.');
  }

  // ── Static icons — fixed dimensions, PWA-compliant ──────────────────────
  const staticIcons: MetadataRoute.Manifest['icons'] = [
    {
      src: '/icons/icon-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'maskable',
    },
    {
      src: '/icons/icon-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
  ];

  // ── Optional branded logo from Firestore (must be PNG) ──────────────────
  const brandLogo: MetadataRoute.Manifest['icons'] =
    seoData.logoUrl && seoData.logoUrl.startsWith('https://')
      ? [
          {
            src: seoData.logoUrl,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
        ]
      : [];

  return {
    name: seoData.title?.split('|')[0].trim() || 'EataLyft',
    short_name: 'EataLyft',
    description:
      seoData.description ||
      'One App, Infinite Moves. Ride-hailing, food delivery, and smart logistics across Cameroon.',
    start_url: '/',
    display: 'standalone',
    background_color: '#221010',
    theme_color: seoData.themeColor || '#f20d0d',
    orientation: 'portrait',
    scope: '/',
    icons: [...staticIcons, ...brandLogo],
    shortcuts: [
      {
        name: 'Book a Ride',
        short_name: 'Ride',
        url: '/ride',
        icons: [{ src: '/icons/icon-192x192.png', sizes: '192x192' }],
      },
      {
        name: 'Order Food',
        short_name: 'Food',
        url: '/food',
        icons: [{ src: '/icons/icon-192x192.png', sizes: '192x192' }],
      },
      {
        name: 'Pilot Terminal',
        short_name: 'Driver',
        url: '/driver/dashboard',
        icons: [{ src: '/icons/icon-192x192.png', sizes: '192x192' }],
      },
      {
        name: 'Mission Radar',
        short_name: 'Agent',
        url: '/agent/dashboard',
        icons: [{ src: '/icons/icon-192x192.png', sizes: '192x192' }],
      },
    ],
  };
}
