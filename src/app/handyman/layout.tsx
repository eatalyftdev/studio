import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('handyman');

export default function HandymanLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
