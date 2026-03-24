import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('bus');

export default function BusLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
