import { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://eatalyft.cm';
  
  const routes = [
    '',
    '/services',
    '/food',
    '/ride',
    '/parcel',
    '/contact',
    '/terms',
    '/privacy',
    '/cookie-policy',
    '/login',
    '/signup',
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: 'daily' as const,
    priority: route === '' ? 1 : 0.8,
  }));

  return routes;
}
