import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('nanny');

export default function NannyLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
