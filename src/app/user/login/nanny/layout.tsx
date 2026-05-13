import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('nanny_login');

export default function NannyLoginLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
