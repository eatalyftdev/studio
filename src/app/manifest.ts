
import { MetadataRoute } from 'next';

/**
 * @fileOverview Universal Ecosystem PWA Manifest.
 * Configured for high-fidelity mobile integration with a primary 
 * focus on Driver/Agent operational readiness.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'EataLyft Technologies Ltd',
    short_name: 'EataLyft',
    description: 'The all-in-one ecosystem for ride-hailing, food delivery, and smart logistics.',
    // Start URL optimized for Driver/Agent immediate dashboard access
    start_url: '/driver/dashboard',
    display: 'standalone',
    background_color: '#221010',
    theme_color: '#f20d0d',
    orientation: 'portrait',
    scope: '/',
    icons: [
      {
        src: '/favicon.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/favicon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
    shortcuts: [
      {
        name: 'Pilot Terminal',
        url: '/driver/dashboard',
      },
      {
        name: 'Mission Radar',
        url: '/agent/dashboard',
      },
      {
        name: 'EataPay Wallet',
        url: '/profile/wallet',
      }
    ],
  };
}
