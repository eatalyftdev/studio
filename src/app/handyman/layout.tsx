import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Book Handyman Services in Bamenda, Cameroon',
  description: 'Book verified plumbers, electricians, carpenters, and skilled tradespeople on-demand in Bamenda and across Cameroon. Fast, trusted home services with EataLyft.',
  keywords: ['handyman Bamenda', 'plumber Cameroon', 'electrician Bamenda', 'home services Cameroon', 'EataLyft handyman', 'artisan Bamenda', 'bricoleur Cameroun', 'technicien maison Cameroun'],
  alternates: { canonical: 'https://eatalyft.cm/handyman' },
  openGraph: {
    title: 'Book Handyman Services in Bamenda, Cameroon | EataLyft',
    description: 'Book verified plumbers, electricians, and skilled tradespeople on-demand in Bamenda and across Cameroon.',
    url: 'https://eatalyft.cm/handyman',
    type: 'website',
  },
};

export default function HandymanLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
