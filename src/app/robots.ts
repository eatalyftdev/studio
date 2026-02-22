import { MetadataRoute } from 'next';

/**
 * @fileOverview Universal Crawler Manifest (robots.txt).
 * Grants access to public discovery nodes while securing administrative 
 * and mission-specific corridors from unauthorized indexing.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: [
        '/', 
        '/services', 
        '/food', 
        '/ride', 
        '/parcel', 
        '/bus', 
        '/handyman', 
        '/nanny', 
        '/travel', 
        '/contact', 
        '/track', 
        '/faq',
        '/terms', 
        '/privacy',
        '/launch'
      ],
      disallow: [
        '/admin/',
        '/agent/',
        '/driver/',
        '/vendor/',
        '/agency/',
        '/hotel/',
        '/dashboard/',
        '/profile/',
        '/chat/',
        '/api/',
        '/checkout/',
        '/settle/',
        '/verify-email'
      ],
    },
    sitemap: 'https://eatalyft.cm/sitemap.xml',
  };
}
