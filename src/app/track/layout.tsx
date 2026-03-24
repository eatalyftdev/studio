import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('track');

export default function TrackLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
