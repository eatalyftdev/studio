import type { Metadata } from 'next';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { HotelSearch } from '@/components/hotels/search';

export const metadata: Metadata = {
  title: { absolute: 'Hotels & Short Stays in Cameroon — EataLyft Travel' },
  description: 'Book hotels, guesthouses and apartments across Cameroon with EataPay. Free cancellation options.',
  alternates: { canonical: 'https://eatalyft.cm/hotels' },
};

export default function HotelsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteNav />
      <main className="flex-1">
        <HotelSearch />
      </main>
      <SiteFooter />
    </div>
  );
}
