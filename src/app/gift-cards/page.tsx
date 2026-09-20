import SiteNav from '@/components/marketing/site-nav';
import GiftCardsCatalog from '@/components/marketing/catalog/gift-cards-catalog';
import SiteFooter from '@/components/marketing/site-footer';
import { buildMetadata } from '@/lib/seo-config';
import { JsonLd, ServiceSchema } from '@/components/seo/jsonld';
import { BREADCRUMB_SCHEMA } from '@/lib/seo-config';

export const metadata = buildMetadata('gift_cards');

const breadcrumb = BREADCRUMB_SCHEMA([
  { name: 'Home', url: 'https://eatalyft.cm' },
  { name: 'Gift Cards', url: 'https://eatalyft.cm/gift-cards' },
]);

export default function GiftCardsPage() {
  return (
    <>
      <JsonLd data={breadcrumb} />
      <ServiceSchema route="gift_cards" />
      <div className="flex min-h-dvh flex-col bg-background">
        <SiteNav />
        <main className="flex-1">
          <GiftCardsCatalog />
        </main>
        <SiteFooter />
      </div>
    </>
  );
}