import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Eatalyft Technologies',
    short_name: 'Eatalyft',
    description: 'One App, Infinite Moves. Ride-hailing, food delivery, and smart logistics.',
    start_url: '/',
    display: 'standalone',
    background_color: '#221010',
    theme_color: '#f20d0d',
    orientation: 'portrait',
    scope: '/',
    icons: [
      {
        src: '/favicon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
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
    ],
  };
}
