import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('signup_handyman');

export default function SignupHandymanLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
