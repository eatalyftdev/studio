import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Book a Ride in Bamenda & Cameroon',
  description: 'Book an affordable motorbike, car, or VIP ride in Bamenda and across Cameroon in seconds. Fast, safe, and reliable ride-hailing with EataLyft.',
  keywords: ['ride hailing Bamenda', 'taxi Bamenda Cameroon', 'moto taxi Cameroon', 'EataLyft ride', 'book a ride Cameroon', 'VTC Cameroun', 'transport Bamenda'],
  alternates: { canonical: 'https://eatalyft.cm/ride' },
  openGraph: {
    title: 'Book a Ride in Bamenda & Cameroon | EataLyft',
    description: 'Book an affordable motorbike, car, or VIP ride in Bamenda and across Cameroon in seconds.',
    url: 'https://eatalyft.cm/ride',
    type: 'website',
  },
};

export default function RideLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
