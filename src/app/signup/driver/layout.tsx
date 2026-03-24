import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('driver_signup');

export default function SignupDriverLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
