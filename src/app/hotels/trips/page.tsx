import type { Metadata } from 'next';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { Trips } from '@/components/hotels/trips';

export const metadata: Metadata = {
  title: { absolute: 'My Trips — EataLyft Travel' },
  description: 'Upcoming, past and cancelled stays with e-vouchers.',
  alternates: { canonical: 'https://eatalyft.cm/hotels/trips' },
};

export default function TripsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteNav />
      <main className="flex-1">
        <Trips />
      </main>
      <SiteFooter />
    </div>
  );
}
