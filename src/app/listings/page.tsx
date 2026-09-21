import type { Metadata } from 'next';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { ListingsBrowse } from '@/components/listings/browse';

export const metadata: Metadata = {
  title: { absolute: 'Homes, Land & Rentals in Cameroon — EataLyft Listings' },
  description: 'Browse verified homes, land, rentals and short-stays across Cameroon. Prices in your currency.',
  alternates: { canonical: 'https://eatalyft.cm/listings' },
};

export default function ListingsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteNav />
      <main className="flex-1">
        <ListingsBrowse />
      </main>
      <SiteFooter />
    </div>
  );
}
