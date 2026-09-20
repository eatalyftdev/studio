import { buildMetadata, BREADCRUMB_SCHEMA } from '@/lib/seo-config';
import { JsonLd, ServiceSchema } from '@/components/seo/jsonld';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('travel');

export default function TravelLayout({ children }: { children: ReactNode }) {
  const breadcrumb = BREADCRUMB_SCHEMA([
    { name: 'Home', url: 'https://eatalyft.cm' },
    { name: 'Travel & Flights', url: 'https://eatalyft.cm/travel' },
  ]);
  return (
    <>
      <JsonLd data={breadcrumb} />
      <ServiceSchema route="travel" />
      {children}
    </>
  );
}