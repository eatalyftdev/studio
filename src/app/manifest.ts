import { MetadataRoute } from 'next';

/**
 * @fileOverview Universal EataLyft PWA Manifest — static only.
 *
 * No Admin SDK / Firestore calls here. The manifest must be instant and
 * never depend on external services that may not be configured.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'EataLyft',
    short_name: 'EataLyft',
    description:
      'One App, Infinite Moves. Ride-hailing, food delivery, and smart logistics across Cameroon.',
    start_url: '/',
    display: 'standalone',
    background_color: '#221010',
    theme_color: '#f20d0d',
    orientation: 'portrait',
    scope: '/',
    icons: [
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
    ],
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
