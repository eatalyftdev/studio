import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin/',
        '/agent/',
        '/driver/',
        '/vendor/',
        '/dashboard/',
        '/profile/',
        '/api/',
      ],
    },
    sitemap: 'https://eatalyft.cm/sitemap.xml',
  };
}
