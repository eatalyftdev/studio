import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('status');

export default function StatusLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}