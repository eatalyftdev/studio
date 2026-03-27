import { buildMetadata, BREADCRUMB_SCHEMA } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('hotels');

export default function HotelsLayout({ children }: { children: ReactNode }) {
  const breadcrumb = BREADCRUMB_SCHEMA([
    { name: 'Home', url: 'https://eatalyft.cm' },
    { name: 'Hotels', url: 'https://eatalyft.cm/hotels' },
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
