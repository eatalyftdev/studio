import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('cookie_policy');

export default function CookiePolicyLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
