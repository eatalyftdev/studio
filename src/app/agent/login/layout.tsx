import { buildMetadata } from '@/lib/seo-config';
import type { ReactNode } from 'react';

export const metadata = buildMetadata('agent_login');

export default function AgentLoginLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
