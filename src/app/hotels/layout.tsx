import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('hotels');

export default function HotelsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
