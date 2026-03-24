import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('services_nanny');

export default function ServiceNannyLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
