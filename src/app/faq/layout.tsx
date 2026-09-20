import { buildMetadata } from '@/lib/seo-config';
import { JsonLd } from '@/components/seo/jsonld';
import { FAQ_SCHEMA } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('faq');

export default function FaqLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <JsonLd data={FAQ_SCHEMA} />
      {children}
    </>
  );
}