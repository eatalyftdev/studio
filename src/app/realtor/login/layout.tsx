import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('realtor_login');

export default function RealtorLoginLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
