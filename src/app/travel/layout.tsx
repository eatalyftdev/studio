import { buildMetadata, BREADCRUMB_SCHEMA } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('travel');

export default function TravelLayout({ children }: { children: ReactNode }) {
  const breadcrumb = BREADCRUMB_SCHEMA([
    { name: 'Home', url: 'https://eatalyft.cm' },
    { name: 'Travel & Flights', url: 'https://eatalyft.cm/travel' },
  ]);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      {children}
    </>
  );
}
