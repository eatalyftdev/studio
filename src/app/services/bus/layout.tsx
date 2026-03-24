import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('services_bus');

export default function ServiceBusLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
