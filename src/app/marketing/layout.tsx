import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './marketing.css';

export const metadata: Metadata = {
  title: { absolute: 'EataLyft — Essential services for Cameroon' },
  description:
    'Bus booking, hotel stays, home care, Agent fulfillment, and secure XAF payments across Cameroon.',
  alternates: { canonical: 'https://eatalyft.cm/marketing' },
  robots: { index: true, follow: true },
};

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      data-marketing
      className={`${GeistSans.variable} ${GeistMono.variable} min-h-[100dvh] bg-[var(--mkt-bg)] text-[var(--mkt-text)] antialiased selection:bg-[var(--mkt-accent)] selection:text-white`}
    >
      <div aria-hidden className="grain" />
      {children}
    </div>
  );
}
