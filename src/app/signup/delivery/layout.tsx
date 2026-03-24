import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('signup_delivery');

export default function SignupDeliveryLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
