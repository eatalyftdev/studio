import { MetadataRoute } from 'next';

/**
 * @fileOverview EataLyft Horizon — Robots.txt Generator
 * Grants crawlers access to all public-facing pages while blocking
 * role-specific dashboards, APIs, and sensitive user routes.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        // Allow all crawlers on public routes
        userAgent: '*',
        allow: [
          '/',
          '/blog',
          '/blog/',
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
          '/cookie-policy',
          '/launch',
        ],
        disallow: [
          '/admin/',
          '/agent/',
          '/driver/',
          '/vendor/',
          '/agency/',
          '/hotel/',
          '/handyman/dashboard',
          '/nanny/dashboard',
          '/dashboard',
          '/profile',
          '/chat/',
          '/api/',
          '/checkout/',
          '/settle/',
          '/wallet',
          '/verify-email',
          '/auth/',
          '/_next/',
          '/static/',
        ],
      },
      {
        // GPTBot — allow marketing content, block everything else
        userAgent: 'GPTBot',
        allow: ['/', '/blog', '/blog/', '/services', '/food', '/ride', '/parcel', '/handyman', '/nanny', '/travel'],
        disallow: ['/api/', '/admin/', '/dashboard/', '/chat/', '/wallet'],
      },
      {
        // CCBot — block entirely (content scraping prevention)
        userAgent: 'CCBot',
        disallow: ['/'],
      },
    ],
    sitemap: 'https://eatalyft.cm/sitemap.xml',
    host: 'https://eatalyft.cm',
  };
}
