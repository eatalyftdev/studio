import { MetadataRoute } from 'next';

/**
 * @fileOverview Universal Ecosystem PWA Manifest.
 * Consolidates all static and dynamic manifest nodes into a single high-fidelity terminal.
 * Configured for mobile integration with a primary focus on User, Driver, and Agent operational readiness.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'EataLyft Technologies Ltd',
    short_name: 'EataLyft',
    description: 'One App, Infinite Moves. Ride-hailing, food delivery, and smart logistics.',
    // Start URL handles role-based redirection automatically via AppInitializer
    start_url: '/',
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
        name: 'Book a Ride',
        url: '/ride',
      },
      {
        name: 'Order Food',
        url: '/food',
      },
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
