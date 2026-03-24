import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Book Bus Tickets Online in Cameroon',
  description: 'Book inter-city and regional bus tickets from your phone. Travel between Bamenda, Douala, Yaoundé, and across Cameroon with EataLyft Bus.',
  keywords: ['bus ticket Cameroon', 'book bus Bamenda', 'inter-city travel Cameroon', 'EataLyft bus', 'billet bus Cameroun', 'voyage Bamenda Douala', 'transport intercity Cameroun'],
  alternates: { canonical: 'https://eatalyft.cm/bus' },
  openGraph: {
    title: 'Book Bus Tickets Online in Cameroon | EataLyft',
    description: 'Book inter-city and regional bus tickets from your phone. Travel between Bamenda, Douala, Yaoundé and beyond.',
    url: 'https://eatalyft.cm/bus',
    type: 'website',
  },
};

export default function BusLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
