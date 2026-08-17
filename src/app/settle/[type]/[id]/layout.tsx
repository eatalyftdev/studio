import { Geist, Geist_Mono } from 'next/font/google';
import './settle.css';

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

export default function SettleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      data-settle
      className={`${geistSans.variable} ${geistMono.variable} min-h-[100dvh] bg-[var(--st-bg)] text-[var(--st-text)] antialiased selection:bg-[var(--st-accent)] selection:text-white`}
    >
      <div aria-hidden className="grain" />
      {children}
    </div>
  );
}
