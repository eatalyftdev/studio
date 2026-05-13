import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('signup_dispatch');

export default function SignupDispatchLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
