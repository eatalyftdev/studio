import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('services_ride');

export default function ServiceRideLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
