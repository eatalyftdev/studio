import { buildMetadata, BREADCRUMB_SCHEMA } from '@/lib/seo-config';
import { JsonLd, ServiceSchema } from '@/components/seo/jsonld';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('food');

export default function FoodLayout({ children }: { children: ReactNode }) {
  const breadcrumb = BREADCRUMB_SCHEMA([
    { name: 'Home', url: 'https://eatalyft.cm' },
    { name: 'Order Food', url: 'https://eatalyft.cm/food' },
  ]);
  return (
    <>
      <JsonLd data={breadcrumb} />
      <ServiceSchema route="food" />
      {children}
    </>
  );
}