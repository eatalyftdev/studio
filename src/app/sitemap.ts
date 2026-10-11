import { MetadataRoute } from 'next';
import { getActiveMarketingSlugs } from '@/lib/services-config';

/**
 * @fileOverview EataLyft — Sitemap Generator
 *
 * Includes ONLY publicly indexable pages:
 *  • Home, about, gallery, status, offers, launch
 *  • All primary service verticals and the /services hub
 *  • EataPay, gift cards, eSIM, games, and realty catalog pages
 *  • Blog index + individual published posts (from Firestore)
 *
 * Auth, role, dashboard, wallet, checkout, chat, tracking, and search pages
 * are intentionally EXCLUDED. Languages are self-canonicals because the site
 * switches EN/FR client-side and has no per-language URLs (see SEO-AUDIT.md).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = 'https://eatalyft.cm';

  const now = new Date();

  const langs = (path: string) => ({
    languages: {
      'en-CM': `${base}${path}`,
      'fr-CM': `${base}${path}`,
      'x-default': `${base}${path}`,
    },
  });

  type Entry = {
    url: string;
    lastModified?: Date;
    changeFrequency?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
    priority?: number;
    alternates?: { languages?: Record<string, string> };
  };

  const e = (
    path: string,
    priority: number,
    changeFrequency: Entry['changeFrequency'],
    lastModified: Date = now
  ): Entry => ({
    url: `${base}${path}`,
    lastModified,
    changeFrequency,
    priority,
    alternates: langs(path),
  });

  const staticRoutes: Entry[] = [
    // ── Home & company ────────────────────────────────────────────────────
    e('/',                     1.0,  'daily'),
    e('/about',                0.7,  'monthly'),
    e('/gallery',              0.6,  'monthly'),
    e('/status',               0.4,  'always'),
    e('/offers',               0.6,  'weekly'),
    e('/launch',               0.5,  'monthly'),

    // ── Primary service verticals ─────────────────────────────────────────
    e('/ride',                 0.95, 'daily'),
    e('/food',                 0.95, 'daily'),
    e('/parcel',               0.95, 'daily'),
    e('/bus',                  0.9,  'daily'),
    e('/handyman',             0.9,  'weekly'),
    e('/nanny',                0.9,  'weekly'),
    e('/travel',               0.9,  'weekly'),
    e('/hotels',               0.9,  'weekly'),

    // ── Catalog & new verticals ───────────────────────────────────────────
    e('/payments',             0.8,  'weekly'),
    e('/gift-cards',           0.8,  'weekly'),
    e('/esim',                 0.8,  'weekly'),
    e('/games',                0.6,  'monthly'),
    e('/realty',               0.7,  'weekly'),

    // ── Services hub & sub-pages ──────────────────────────────────────────
    // Only URLs that actually render a page belong here. The legacy short
    // /services/<slug> URLs were consolidated into /services/<slug>-service by
    // next.config.js redirects, so listing them submitted 8 redirect targets to
    // search engines as if they were destinations. /services/ride was a
    // redirect-only stub page; it now lives in that same redirect table.
    // Detail pages come from the registry so activating a service publishes it.
    e('/services',             0.9,  'weekly'),
    e('/services/rentals',     0.6,  'monthly'),
    ...getActiveMarketingSlugs().map((slug) => e(`/services/${slug}`, 0.8, 'weekly')),

    // ── Blog index ────────────────────────────────────────────────────────
    e('/blog',                 0.9,  'daily'),

    // ── Tracking, support & info ──────────────────────────────────────────
    e('/track',                0.7,  'always'),
    e('/faq',                  0.7,  'monthly'),
    e('/contact',              0.7,  'monthly'),

    // ── Legal & policy ────────────────────────────────────────────────────
    e('/terms',                0.4,  'yearly'),
    e('/privacy',              0.4,  'yearly'),
    e('/cookie-policy',        0.3,  'yearly'),
  ];

  // ── Dynamic blog posts ───────────────────────────────────────────────────
  let blogEntries: MetadataRoute.Sitemap = [];
  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (db) {
      const snap = await db
        .collection('blog_posts')
        .where('status', '==', 'published')
        .orderBy('publishedAt', 'desc')
        .limit(200)
        .get();

      blogEntries = snap.docs.map((doc) => {
        const data = doc.data();
        const slug: string = data.slug || doc.id;
        const publishedAt: Date =
          data.publishedAt?.toDate ? data.publishedAt.toDate() : now;
        return {
          url: `${base}/blog/${slug}`,
          lastModified: publishedAt,
          changeFrequency: 'weekly' as const,
          priority: 0.75,
          alternates: langs(`/blog/${slug}`),
        };
      });
    }
  } catch {
    // Firebase Admin not configured in this environment — blog posts omitted
  }

  return [...staticRoutes, ...blogEntries];
}