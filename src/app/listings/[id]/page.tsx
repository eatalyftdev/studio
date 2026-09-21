import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { ListingDetail } from '@/components/listings/detail';

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="flex min-h-screen flex-col">
      <SiteNav />
      <main className="flex-1">
        <ListingDetail id={id} />
      </main>
      <SiteFooter />
    </div>
  );
}
