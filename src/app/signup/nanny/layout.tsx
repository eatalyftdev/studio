import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('signup_nanny');

export default function SignupNannyLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
