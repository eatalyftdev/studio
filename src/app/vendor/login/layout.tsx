import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('vendor_login');

export default function VendorLoginLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
