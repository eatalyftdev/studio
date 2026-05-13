import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('hotel_login');

export default function HotelLoginLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
