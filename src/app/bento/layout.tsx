import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './bento.css';

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'EataLyft Dispatch — Bento Command Center',
  description: 'Premium Bento 2.0 admin dashboard concept with perpetual micro-interactions.',
  robots: { index: false, follow: false },
};

export default function BentoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-bento
      className={`${geistSans.variable} ${geistMono.variable} min-h-[100dvh] bg-[var(--b-bg)] text-[var(--b-ink)] antialiased selection:bg-[var(--b-accent)] selection:text-white`}
    >
      {children}
    </div>
  );
}
