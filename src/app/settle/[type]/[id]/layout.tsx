import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './settle.css';

export default function SettleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      data-settle
      className={`${GeistSans.variable} ${GeistMono.variable} min-h-[100dvh] bg-[var(--st-bg)] text-[var(--st-text)] antialiased selection:bg-[var(--st-accent)] selection:text-white`}
    >
      <div aria-hidden className="grain" />
      {children}
    </div>
  );
}
