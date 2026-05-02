import { buildMetadata, BREADCRUMB_SCHEMA } from '@/lib/seo-config';
import type { ReactNode } from 'react';
import ThemeInitializer from '@/components/theme-initializer';

export const metadata = buildMetadata('nanny');

export default function NannyLayout({ children }: { children: ReactNode }) {
  const breadcrumb = BREADCRUMB_SCHEMA([
    { name: 'Home', url: 'https://eatalyft.cm' },
    { name: 'Nanny & Childcare', url: 'https://eatalyft.cm/nanny' },
  ]);
  return (
    <>
      <ThemeInitializer />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      {children}
    </>
  );
}
