import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('offers');

export default function OffersLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}