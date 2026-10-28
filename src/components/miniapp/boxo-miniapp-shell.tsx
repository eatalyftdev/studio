'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import appboxo from '@appboxo/js-sdk';
import {
  ArrowUpRight,
  BedDouble,
  Gamepad2,
  Gift,
  Receipt,
  Smartphone,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type MiniappService = {
  name: string;
  description: string;
  href?: string;
  icon: LucideIcon;
  status: string;
  available: boolean;
};

const SERVICES: MiniappService[] = [
  {
    name: 'eSIM & Data',
    description: 'Stay connected with instant data plans for Cameroon and beyond.',
    href: '/esim',
    icon: Smartphone,
    status: 'Browse',
    available: true,
  },
  {
    name: 'Hotels & Stays',
    description: 'Find hotels, guesthouses and apartments across Cameroon.',
    href: '/hotels',
    icon: BedDouble,
    status: 'Browse',
    available: true,
  },
  {
    name: 'Gift Cards',
    description: 'Send digital gift cards for the services people use every day.',
    href: '/gift-cards',
    icon: Gift,
    status: 'Browse',
    available: true,
  },
  {
    name: 'Games & Rewards',
    description: 'Free-to-play points, streaks and service rewards.',
    icon: Gamepad2,
    status: 'Coming soon',
    available: false,
  },
  {
    name: 'Bill Payments',
    description: 'Pay utilities and subscriptions from one secure place.',
    icon: Receipt,
    status: 'Coming soon',
    available: false,
  },
];

export function BoxoMiniappShell() {
  const [inBoxo, setInBoxo] = useState(false);

  useEffect(() => {
    const webView = appboxo.isWebView();
    setInBoxo(webView);
    if (webView) appboxo.init();
  }, []);

  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#08080a] font-display text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(circle_at_top,rgba(220,38,38,0.24),transparent_68%)]"
      />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-sm font-black text-primary-foreground shadow-lg shadow-primary/20">
              E
            </span>
            <div>
              <p className="text-sm font-black uppercase tracking-[0.18em]">EataLyft</p>
              <p className="text-[11px] font-medium text-white/45">Services</p>
            </div>
          </div>
          {inBoxo ? (
            <button
              type="button"
              onClick={() => appboxo.send('AppBoxoWebAppCloseMiniapp')}
              className="flex size-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Close mini app"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </header>

        <section className="pb-8 pt-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
            <span
              className={`size-1.5 rounded-full ${inBoxo ? 'bg-emerald-400' : 'bg-amber-400'}`}
            />
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/60">
              {inBoxo ? 'Opened in EataLyft' : 'Browser preview'}
            </span>
          </div>
          <h1 className="mt-6 max-w-lg text-[2.6rem] font-black uppercase leading-[0.92] tracking-[-0.06em]">
            Your services.
            <br />
            <span className="text-primary">One place.</span>
          </h1>
          <p className="mt-4 max-w-md text-sm font-medium leading-relaxed text-white/50">
            {inBoxo
              ? 'Choose a service to continue without leaving the app.'
              : 'Open Services from the EataLyft app for the full in-app experience.'}
          </p>
        </section>

        <section className="grid flex-1 content-start gap-3">
          {SERVICES.map((service) => {
            const Icon = service.icon;
            const content = (
              <>
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/[0.08] text-primary">
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-black uppercase tracking-tight">
                      {service.name}
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/45">
                      {service.status}
                    </span>
                  </span>
                  <span className="mt-1 block text-xs font-medium leading-relaxed text-white/40">
                    {service.description}
                  </span>
                </span>
                {service.available ? (
                  <ArrowUpRight className="size-4 shrink-0 text-white/30 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
                ) : null}
              </>
            );

            return service.href ? (
              <Link
                key={service.name}
                href={service.href}
                className="group flex items-center gap-4 rounded-[1.6rem] border border-white/10 bg-white/[0.035] p-4 transition-colors hover:border-primary/30 hover:bg-white/[0.06] active:scale-[0.99]"
              >
                {content}
              </Link>
            ) : (
              <div
                key={service.name}
                className="flex items-center gap-4 rounded-[1.6rem] border border-white/5 bg-white/[0.02] p-4"
              >
                {content}
              </div>
            );
          })}
        </section>

        <footer className="pt-8">
          <p className="text-center text-[10px] font-semibold uppercase tracking-[0.18em] text-white/25">
            EataLyft · Secure in-app services
          </p>
        </footer>
      </div>
    </main>
  );
}
