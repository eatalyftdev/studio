import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('vendor_signup');

export default function SignupVendorLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
