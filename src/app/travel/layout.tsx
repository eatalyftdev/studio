import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('travel');

export default function TravelLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
