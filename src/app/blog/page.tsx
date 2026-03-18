import type { Metadata } from 'next';
import { getDb } from '@/ai/firebase';
import BlogClientPage from './blog-client';

export const metadata: Metadata = {
  title: 'EataLyft Blog — Ride, Food & Delivery Insights in Cameroon',
  description: 'Explore guides, tips, and updates on ride booking in Bamenda, food delivery Cameroon, earn money driving Cameroon, and taxi app Cameroon from EataLyft.',
  keywords: [
    'ride booking in Bamenda',
    'delivery services Cameroon',
    'taxi app Cameroon',
    'earn money driving Cameroon',
    'food delivery Bamenda',
    'EataLyft blog',
    'transport Cameroon',
    'logistics Africa',
  ],
  openGraph: {
    title: 'EataLyft Blog — Ride, Food & Delivery Insights in Cameroon',
    description: 'Tips, news, and guides from the #1 mobility super-app in Cameroon.',
    type: 'website',
    locale: 'en_CM',
    siteName: 'EataLyft',
    images: [{ url: 'https://eatalyft.cm/og-blog.jpg', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EataLyft Blog',
    description: 'Tips, news, and guides from the #1 mobility super-app in Cameroon.',
  },
  alternates: { canonical: 'https://eatalyft.cm/blog' },
};

export const revalidate = 60;

async function getBlogPosts() {
  try {
    const db = getDb();
    if (!db) return [];
    const timeout = new Promise<null>(r => setTimeout(() => r(null), 4000));
    const query = db
      .collection('blog_posts')
      .orderBy('publishedAt', 'desc')
      .limit(50)
      .get();
    const snap = await Promise.race([query, timeout]);
    if (!snap) return [];
    return snap.docs
      .map((d: any) => ({ id: d.id, ...(d.data() as any) }))
      .filter((p: any) => p.id !== '_init');
  } catch {
    return [];
  }
}

export default async function BlogPage() {
  const posts = await getBlogPosts();
  return <BlogClientPage initialPosts={posts} />;
}
