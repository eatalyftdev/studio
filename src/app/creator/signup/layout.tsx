import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('creator_signup');

export default function CreatorRegisterLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
