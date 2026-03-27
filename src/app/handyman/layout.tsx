import { buildMetadata, BREADCRUMB_SCHEMA } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('handyman');

export default function HandymanLayout({ children }: { children: ReactNode }) {
  const breadcrumb = BREADCRUMB_SCHEMA([
    { name: 'Home', url: 'https://eatalyft.cm' },
    { name: 'Handyman Services', url: 'https://eatalyft.cm/handyman' },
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
