import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('terms');

export default function TermsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
