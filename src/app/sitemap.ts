import { MetadataRoute } from 'next';

/**
 * @fileOverview EataLyft Horizon — Sitemap Generator
 * Registers all public routes with accurate priorities and change frequencies
 * so search engines index the most important pages first.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://eatalyft.cm';

  type Entry = {
    url: string;
    lastModified: Date;
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
    priority: number;
  };

  const now = new Date();

  // Helper to build a single sitemap entry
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

  return [
    // ── Core landing / marketing ──────────────────────────────────────────
    e('/',               1.0, 'daily'),
    e('/services',       0.95, 'weekly'),
    e('/launch',         0.9,  'monthly'),

    // ── Primary service verticals ─────────────────────────────────────────
    e('/ride',           0.9,  'daily'),
    e('/food',           0.9,  'daily'),
    e('/parcel',         0.9,  'daily'),
    e('/bus',            0.85, 'daily'),
    e('/handyman',       0.85, 'weekly'),
    e('/nanny',          0.85, 'weekly'),
    e('/travel',         0.85, 'weekly'),

    // ── Blog ─────────────────────────────────────────────────────────────
    e('/blog',           0.9,  'daily'),

    // ── Tracking & support ────────────────────────────────────────────────
    e('/track',          0.8,  'always'),
    e('/faq',            0.7,  'monthly'),
    e('/contact',        0.7,  'monthly'),

    // ── Legal & policy ────────────────────────────────────────────────────
    e('/terms',          0.4,  'yearly'),
    e('/privacy',        0.4,  'yearly'),
    e('/cookie-policy',  0.3,  'yearly'),
  ];
}
