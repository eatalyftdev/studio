import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'All Services – Ride, Food, Parcel, Bus & More in Cameroon',
  description: 'Explore all EataLyft services in Cameroon: ride-hailing, food delivery, parcel logistics, bus tickets, handyman services, nanny care, and travel deals. One app for everything.',
  keywords: ['EataLyft services', 'ride food parcel Cameroon', 'all-in-one app Cameroon', 'super app Bamenda', 'services Cameroun', 'livraison transport Cameroun'],
  alternates: { canonical: 'https://eatalyft.cm/services' },
  openGraph: {
    title: 'All Services – Ride, Food, Parcel, Bus & More | EataLyft',
    description: 'Explore all EataLyft services in Cameroon: rides, food delivery, parcels, bus tickets, handyman, nanny, and travel. One app for everything.',
    url: 'https://eatalyft.cm/services',
    type: 'website',
  },
};

export default function ServicesLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
