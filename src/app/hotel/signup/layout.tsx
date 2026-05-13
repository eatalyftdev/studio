import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('signup_hotel');

export default function SignupHotelLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
