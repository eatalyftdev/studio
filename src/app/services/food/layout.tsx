import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('services_food');

export default function ServiceFoodLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
