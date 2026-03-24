import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('services_parcel');

export default function ServiceParcelLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
