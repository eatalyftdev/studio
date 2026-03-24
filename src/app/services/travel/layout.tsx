import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('services_travel');

export default function ServiceTravelLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
