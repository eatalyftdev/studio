import type { Metadata } from 'next';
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
  robots: { index: true, follow: true },
};

export default function BlogPage() {
  return <BlogClientPage />;
}
