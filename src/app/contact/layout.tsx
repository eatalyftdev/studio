import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('contact');

export default function ContactLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
