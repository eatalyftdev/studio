import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('food');

export default function FoodLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
