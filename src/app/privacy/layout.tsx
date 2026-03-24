import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('privacy');

export default function PrivacyLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
