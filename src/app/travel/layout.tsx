import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Travel Deals & Trips in Cameroon',
  description: 'Discover and book travel deals, excursions, and trips across Cameroon. Explore Bamenda, Douala, Yaoundé, Limbe and beyond with EataLyft Travel.',
  keywords: ['travel Cameroon', 'trips Bamenda', 'excursion Cameroon', 'EataLyft travel', 'voyage Cameroun', 'tourisme Bamenda', 'deals voyage Cameroun', 'book trip Cameroon'],
  alternates: { canonical: 'https://eatalyft.cm/travel' },
  openGraph: {
    title: 'Travel Deals & Trips in Cameroon | EataLyft',
    description: 'Discover and book travel deals, excursions, and trips across Cameroon. Explore Bamenda, Douala, Yaoundé and beyond.',
    url: 'https://eatalyft.cm/travel',
    type: 'website',
  },
};

export default function TravelLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
