'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, Route } from 'lucide-react';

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
    >
      <nav className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-6 md:px-12">
        <a href="#" className="group flex items-center gap-2.5">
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

        <button
          aria-label="Toggle menu"
          onClick={() => setOpen((v) => !v)}
          className="grid size-10 place-items-center rounded-xl border border-[var(--mkt-line)] text-[var(--mkt-text)] md:hidden"
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 100, damping: 20 }}
            className="overflow-hidden border-b border-[var(--mkt-line)] bg-[var(--mkt-bg)]/95 backdrop-blur-xl md:hidden"
          >
            <div className="space-y-1 px-6 py-4">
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
              <a
                href="/user/login"
                onClick={() => setOpen(false)}
                className="mt-2 block rounded-full bg-[var(--mkt-accent)] px-5 py-3 text-center text-sm font-medium text-white"
              >
                Start a request
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
