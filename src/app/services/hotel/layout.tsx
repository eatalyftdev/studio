import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('services_hotel');

export default function ServiceHotelLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
