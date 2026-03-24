import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('driver_login');

export default function DriverLoginLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
