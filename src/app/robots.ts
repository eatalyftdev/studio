import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/services', '/food', '/ride', '/parcel', '/contact', '/track', '/terms', '/privacy'],
      disallow: [
        '/admin/',
        '/agent/',
        '/driver/',
        '/vendor/',
        '/dashboard/',
        '/profile/',
        '/chat/',
        '/api/',
        '/checkout/',
        '/verify-email'
      ],
    },
    sitemap: 'https://eatalyft.cm/sitemap.xml',
  };
}
