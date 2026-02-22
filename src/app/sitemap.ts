import { MetadataRoute } from 'next';

/**
 * @fileOverview Universal Ecosystem Sitemap Generator.
 * Dynamically registers all primary service corridors and marketing nodes
 * for high-fidelity indexing in search engine registries.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://eatalyft.cm';
  
  const routes = [
    '',
    '/services',
    '/food',
    '/ride',
    '/parcel',
    '/bus',
    '/handyman',
    '/nanny',
    '/travel',
    '/contact',
    '/terms',
    '/privacy',
    '/cookie-policy',
    '/track',
    '/faq'
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: 'daily' as const,
    priority: route === '' ? 1 : 0.8,
  }));

  return routes;
}
