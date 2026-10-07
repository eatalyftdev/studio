import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './bento.css';

export const metadata: Metadata = {
  title: 'EataLyft Dispatch — Bento Command Center',
  description: 'Premium Bento 2.0 admin dashboard concept with perpetual micro-interactions.',
  robots: { index: false, follow: false },
};

export default function BentoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-bento
      className={`${GeistSans.variable} ${GeistMono.variable} min-h-[100dvh] bg-[var(--b-bg)] text-[var(--b-ink)] antialiased selection:bg-[var(--b-accent)] selection:text-white`}
    >
      {children}
    </div>
  );
}
