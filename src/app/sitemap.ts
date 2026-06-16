import { MetadataRoute } from 'next';

/**
 * @fileOverview EataLyft Horizon — Sitemap Generator
 *
 * Covers ALL public and role-specific login/signup pages.
 * Also dynamically includes individual blog post URLs fetched
 * from Firestore so Google indexes every article.
 * Blocked routes (admin, dispatch, ledger, private dashboards)
 * are intentionally excluded.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = 'https://eatalyft.cm';

  type Entry = {
    url: string;
    lastModified: Date;
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
    priority: number;
  };

  const now = new Date();

  const e = (
    path: string,
    priority: number,
    freq: Entry['changeFrequency']
  ): Entry => ({
    url: `${base}${path}`,
    lastModified: now,
    changeFrequency: freq,
    priority,
  });

  const staticRoutes: Entry[] = [
    // ── Home ─────────────────────────────────────────────────────────────
    e('/',                           1.0,  'daily'),

    // ── Primary service verticals ─────────────────────────────────────────
    e('/ride',                       0.95, 'daily'),
    e('/food',                       0.95, 'daily'),
    e('/parcel',                     0.95, 'daily'),
    e('/bus',                        0.9,  'daily'),
    e('/handyman',                   0.9,  'weekly'),
    e('/nanny',                      0.9,  'weekly'),
    e('/travel',                     0.9,  'weekly'),
    e('/hotels',                     0.9,  'weekly'),

    // ── Services hub & sub-pages ──────────────────────────────────────────
    e('/services',                   0.9,  'weekly'),
    // /services/ride → redirects to /ride (consolidated booking page)
    e('/services/food',              0.8,  'weekly'),
    e('/services/parcel',            0.8,  'weekly'),
    e('/services/bus',               0.8,  'weekly'),
    e('/services/handyman',          0.8,  'weekly'),
    e('/services/nanny',             0.8,  'weekly'),
    e('/services/hotel',             0.8,  'weekly'),
    e('/services/travel',            0.8,  'weekly'),

    // ── Blog index ────────────────────────────────────────────────────────
    e('/blog',                       0.9,  'daily'),

    // ── Tracking, support & info ──────────────────────────────────────────
    e('/track',                      0.8,  'always'),
    e('/faq',                        0.75, 'monthly'),
    e('/contact',                    0.75, 'monthly'),
    e('/launch',                     0.85, 'monthly'),
    e('/status',                     0.5,  'always'),

    // ── User auth pages ───────────────────────────────────────────────────
    e('/login',                      0.85, 'monthly'),
    e('/signup',                     0.9,  'monthly'),
    e('/forgot-password',            0.6,  'yearly'),

    // ── Driver pages (public) ─────────────────────────────────────────────
    e('/driver/login',               0.85, 'monthly'),
    e('/driver/signup',              0.9,  'monthly'),
    e('/signup/driver',              0.85, 'monthly'),
    e('/signup/driver/signup',     0.8,  'monthly'),

    // ── Vendor / Restaurant pages (public) ───────────────────────────────
    e('/vendor/login',               0.85, 'monthly'),
    e('/vendor/signup',              0.9,  'monthly'),
    e('/signup/vendor',              0.85, 'monthly'),

    // ── Delivery Agent pages (public) ────────────────────────────────────
    e('/agent/login',                0.85, 'monthly'),
    e('/signup/delivery',            0.9,  'monthly'),
    e('/signup/delivery/login',      0.75, 'monthly'),
    e('/signup/delivery/register',   0.75, 'monthly'),

    // ── Bus Agency pages (public) ─────────────────────────────────────────
    e('/signup/agency',              0.85, 'monthly'),
    e('/signup/agency/login',        0.75, 'monthly'),

    // ── Handyman pages (public) ───────────────────────────────────────────
    e('/login/handyman',             0.85, 'monthly'),
    e('/signup/handyman',            0.9,  'monthly'),

    // ── Nanny pages (public) ──────────────────────────────────────────────
    e('/login/nanny',                0.85, 'monthly'),
    e('/signup/nanny',               0.9,  'monthly'),

    // ── Hotel Manager pages (public) ─────────────────────────────────────
    e('/login/hotel',                0.85, 'monthly'),
    e('/signup/hotel',               0.9,  'monthly'),

    // ── Influencer pages (public) ─────────────────────────────────────────
    e('/signup/influencer',          0.85, 'monthly'),

    // ── Dispatcher signup (public) ────────────────────────────────────────
    e('/signup/dispatch',            0.8,  'monthly'),

    // ── Legal & policy ────────────────────────────────────────────────────
    e('/terms',                      0.4,  'yearly'),
    e('/privacy',                    0.4,  'yearly'),
    e('/cookie-policy',              0.3,  'yearly'),
  ];

  // ── Dynamic blog posts ───────────────────────────────────────────────────
  let blogEntries: Entry[] = [];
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
        };
      });
    }
  } catch {
    // Firebase Admin not configured in this environment — blog posts omitted
  }

  return [...staticRoutes, ...blogEntries];
}
