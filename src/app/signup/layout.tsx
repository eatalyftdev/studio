import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('signup');

export default function SignupLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
