import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('launch');

export default function LaunchLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
