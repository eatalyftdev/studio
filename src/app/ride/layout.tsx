import { buildMetadata, BREADCRUMB_SCHEMA } from '@/lib/seo-config';
import { JsonLd, ServiceSchema } from '@/components/seo/jsonld';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('ride');

export default function RideLayout({ children }: { children: ReactNode }) {
  const breadcrumb = BREADCRUMB_SCHEMA([
    { name: 'Home', url: 'https://eatalyft.cm' },
    { name: 'Book a Ride', url: 'https://eatalyft.cm/ride' },
  ]);
  return (
    <>
      <JsonLd data={breadcrumb} />
      <ServiceSchema route="ride" />
      {children}
    </>
  );
}