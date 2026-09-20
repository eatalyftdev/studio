import SiteNav from '@/components/marketing/site-nav';
import EsimCatalog from '@/components/marketing/catalog/esim-catalog';
import SiteFooter from '@/components/marketing/site-footer';
import { buildMetadata, BREADCRUMB_SCHEMA } from '@/lib/seo-config';
import { JsonLd, ServiceSchema } from '@/components/seo/jsonld';

export const metadata = buildMetadata('esim');

const breadcrumb = BREADCRUMB_SCHEMA([
  { name: 'Home', url: 'https://eatalyft.cm' },
  { name: 'eSIM & Data Plans', url: 'https://eatalyft.cm/esim' },
]);

export default function EsimPage() {
  return (
    <>
      <JsonLd data={breadcrumb} />
      <ServiceSchema route="esim" />
      <div className="flex min-h-dvh flex-col bg-background">
        <SiteNav />
        <main className="flex-1">
          <EsimCatalog />
        </main>
        <SiteFooter />
      </div>
    </>
  );
}