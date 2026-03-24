import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('parcel');

export default function ParcelLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
