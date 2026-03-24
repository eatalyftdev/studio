import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Parcel & Package Delivery in Cameroon',
  description: 'Send packages same-day across Bamenda and all major cities in Cameroon. Reliable, tracked parcel delivery for individuals and businesses with EataLyft.',
  keywords: ['parcel delivery Cameroon', 'package delivery Bamenda', 'same day delivery Cameroon', 'EataLyft parcel', 'livraison colis Cameroun', 'logistics Bamenda', 'courier service Cameroon'],
  alternates: { canonical: 'https://eatalyft.cm/parcel' },
  openGraph: {
    title: 'Parcel & Package Delivery in Cameroon | EataLyft',
    description: 'Send packages same-day across Bamenda and all major cities in Cameroon. Reliable, tracked parcel delivery.',
    url: 'https://eatalyft.cm/parcel',
    type: 'website',
  },
};

export default function ParcelLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
