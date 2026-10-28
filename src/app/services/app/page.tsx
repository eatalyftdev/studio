import type { Metadata } from 'next';
import { BoxoMiniappShell } from '@/components/miniapp/boxo-miniapp-shell';

export const metadata: Metadata = {
  title: { absolute: 'EataLyft Services' },
  description: 'Open EataLyft services from inside the EataLyft app.',
  robots: { index: false, follow: false, nocache: true },
  alternates: { canonical: 'https://eatalyft.cm/services/app' },
};

export default function ServicesMiniappPage() {
  return <BoxoMiniappShell />;
}
