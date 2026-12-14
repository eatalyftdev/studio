import type { Metadata } from 'next';
import BlogClientPage from './blog-client';

export const metadata: Metadata = {
  title: {
    absolute: 'EataLyft Blog — Travel, EatPay & Super-App Insights in Cameroon',
  },
  description: 'Explore guides, tips, and updates on intercity bus travel, EatPay digital wallet, hotel stays, real estate, and Boxo mini-apps across Cameroon.',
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
    title: 'EataLyft Blog — Travel, EatPay & Super-App Insights in Cameroon',
    description: 'Tips, news, and guides from the #1 mobility super-app in Cameroon.',
    type: 'website',
    locale: 'en_CM',
    siteName: 'EataLyft',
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
