import { MetadataRoute } from 'next';
import { getDb } from '@/ai/firebase';

/**
 * @fileOverview Universal Ecosystem PWA Manifest.
 * Dynamically synchronizes website identity with the Firestore branding manifest.
 * Optimized for mobile integration with a primary focus on Role-Based operational readiness.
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
  } catch (error) {
      console.warn("[Manifest Engine] Registry latent, using fallback nodes.");
  }

  const logoUrl = seoData.logoUrl || '/favicon.png';

  return {
    name: seoData.title?.split('|')[0].trim() || 'EataLyft Technologies Ltd',
    short_name: 'EataLyft',
    description: seoData.description || 'One App, Infinite Moves. Ride-hailing, food delivery, and smart logistics.',
    start_url: '/',
    display: 'standalone',
    background_color: '#221010',
    theme_color: '#f20d0d',
    orientation: 'portrait',
    scope: '/',
    icons: [
      {
        src: logoUrl,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: logoUrl,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
    shortcuts: [
      {
        name: 'Book a Ride',
        url: '/ride',
        icons: [{ src: '/car-icon.svg', sizes: '192x192' }]
      },
      {
        name: 'Order Food',
        url: '/food',
        icons: [{ src: '/food-icon.svg', sizes: '192x192' }]
      },
      {
        name: 'Pilot Terminal',
        url: '/driver/dashboard',
        icons: [{ src: '/car-icon.svg', sizes: '192x192' }]
      },
      {
        name: 'Mission Radar',
        url: '/agent/dashboard',
        icons: [{ src: '/bike-icon.svg', sizes: '192x192' }]
      }
    ],
  };
}
