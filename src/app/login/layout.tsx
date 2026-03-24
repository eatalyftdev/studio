import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('login');

export default function LoginLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
