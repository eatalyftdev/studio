import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('services_handyman');

export default function ServiceHandymanLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
