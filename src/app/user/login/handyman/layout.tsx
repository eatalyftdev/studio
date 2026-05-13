import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('handyman_login');

export default function HandymanLoginLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
