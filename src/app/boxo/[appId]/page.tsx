import type { Metadata } from 'next';
import { BoxoHostFrame } from '@/components/boxo/BoxoHostFrame';

export const metadata: Metadata = {
  title: { absolute: 'EataLyft Services' },
  description: 'Open a Boxo mini-app securely with your EataLyft wallet.',
  robots: { index: false, follow: false, nocache: true },
};

export default async function BoxoHostPage({
  params,
}: {
  params: Promise<{ appId: string }>;
}) {
  const { appId } = await params;
  return <BoxoHostFrame appId={decodeURIComponent(appId)} />;
}
