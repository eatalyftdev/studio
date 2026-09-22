'use client';

import { useEffect, useState } from 'react';
import { Route } from 'lucide-react';
import { AnimatedHamburger, MobileNavDrawer } from '@/components/nav';

const LINKS = [
  { label: 'Core services', href: '#services' },
  { label: 'How it works', href: '#how' },
  { label: 'Payments', href: '#cta' },
  { label: 'Games', href: '/games' },
];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${
        scrolled
          ? 'border-b border-[var(--mkt-line)] bg-[var(--mkt-bg)]/80 backdrop-blur-xl'
          : 'border-b border-transparent bg-transparent'
      }`}
      style={{
        paddingTop: 'var(--safe-top)',
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
    >
      <nav className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-6 md:px-12">
        <a href="/" className="group flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-[var(--mkt-accent-soft)] text-[var(--mkt-accent)] transition-transform duration-300 group-hover:-rotate-6">
            <Route size={18} strokeWidth={1.75} />
          </span>
          <span className="text-[17px] font-semibold tracking-tight">
            EataLyft
          </span>
        </a>

        <div className="hidden items-center gap-8 md:flex">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-sm text-[var(--mkt-muted)] transition-colors hover:text-[var(--mkt-text)]"
            >
              {l.label}
            </a>
          ))}
        </div>

        <div className="hidden items-center gap-3 md:flex">
          <a
            href="/user/login"
            className="rounded-full px-5 py-2.5 text-sm font-medium text-[var(--mkt-text)] transition-colors hover:bg-white/5"
          >
            Sign in
          </a>
          <a
            href="/user/login"
            className="rounded-full bg-[var(--mkt-accent)] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--mkt-accent-strong)] active:scale-[0.98]"
          >
            Start a request
          </a>
        </div>

        <AnimatedHamburger
          open={open}
          onOpenChange={setOpen}
          openLabel="Toggle menu"
          closeLabel="Close menu"
          controlsId="landing-nav-menu"
          className="md:hidden border-[var(--mkt-line)] bg-transparent text-[var(--mkt-text)] hover:text-[var(--mkt-text)]"
        />
      </nav>

      <MobileNavDrawer
        open={open}
        onOpenChange={setOpen}
        title="EataLyft"
        description="Navigation"
        side="left"
        widthClass="w-[min(320px,88vw)]"
        className="bg-[var(--mkt-bg)] text-[var(--mkt-text)]"
      >
        <div className="flex-1 space-y-1 overflow-y-auto px-6 py-6">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="block rounded-xl px-3 py-3 text-[15px] text-[var(--mkt-muted)] transition-colors hover:bg-white/5 hover:text-[var(--mkt-text)]"
            >
              {l.label}
            </a>
          ))}
          <div className="mt-4 space-y-2 border-t border-[var(--mkt-line)] pt-4">
            <a
              href="/user/login"
              onClick={() => setOpen(false)}
              className="block rounded-full bg-[var(--mkt-accent)] px-5 py-3 text-center text-sm font-medium text-white transition-colors hover:bg-[var(--mkt-accent-strong)]"
            >
              Start a request
            </a>
            <a
              href="/user/login"
              onClick={() => setOpen(false)}
              className="block rounded-full border border-[var(--mkt-line)] px-5 py-3 text-center text-sm font-medium text-[var(--mkt-text)] transition-colors hover:bg-white/5"
            >
              Sign in
            </a>
          </div>
        </div>
      </MobileNavDrawer>
    </header>
  );
}
