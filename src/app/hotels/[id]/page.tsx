import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { HotelDetail } from '@/components/hotels/detail';

export default async function HotelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ checkIn?: string; checkOut?: string; guests?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="flex min-h-screen flex-col">
      <SiteNav />
      <main className="flex-1">
        <HotelDetail
          id={id}
          checkIn={sp.checkIn ?? today}
          checkOut={sp.checkOut ?? today}
          guests={Number(sp.guests ?? 1)}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
