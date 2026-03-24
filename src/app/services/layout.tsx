import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('services');

export default function ServicesLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
