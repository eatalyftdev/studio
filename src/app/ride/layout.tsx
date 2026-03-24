import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('ride');

export default function RideLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
