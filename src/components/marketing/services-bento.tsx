'use client';

import Link from 'next/link';
import { useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  Bus,
  Gamepad2,
  Gift,
  Home,
  Package,
  Plane,
  Send,
  Wallet,
  Wifi,
} from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { SectionHeading, Reveal } from '@/components/marketing/section-heading';

const services = [
  { href: '/payments', icon: Send, title: 'svc_pay_title', desc: 'svc_pay_desc' },
  { href: '/gift-cards', icon: Gift, title: 'svc_gift_title', desc: 'svc_gift_desc' },
  { href: '/esim', icon: Wifi, title: 'svc_esim_title', desc: 'svc_esim_desc' },
  { href: '/travel', icon: Plane, title: 'svc_flight_title', desc: 'svc_flight_desc' },
  { href: '/bus', icon: Bus, title: 'svc_bus_title', desc: 'svc_bus_desc' },
  { href: '/realty', icon: Home, title: 'svc_home_title', desc: 'svc_home_desc' },
  { href: '/games', icon: Gamepad2, title: 'svc_game_title', desc: 'svc_game_desc' },
  { href: '/parcel', icon: Package, title: 'svc_deliv_title', desc: 'svc_deliv_desc' },
] as const;

export function ServicesBento() {
  const { t } = useTranslation();
  const reduced = useReducedMotion();

  return (
    <section id="services" className="relative py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t('sec_services')}
          title={t('svc_h')}
          titleAccent={t('svc_h_accent')}
          sub={t('svc_sub')}
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Reveal className="sm:col-span-2 sm:row-span-2">
            <Link
              href="/payments"
              className="group relative flex h-full min-h-[360px] flex-col justify-between overflow-hidden rounded-[1.75rem] bg-brand-gradient p-7 text-white shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-16 size-52 rounded-full bg-white/15 blur-2xl transition-transform duration-500 group-hover:scale-125"
              />
              <div className="relative flex items-start justify-between">
                <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
                  <Wallet className="size-5" aria-hidden="true" />
                </span>
                <ArrowUpRight
                  className="size-5 text-white/70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  aria-hidden="true"
                />
              </div>
              <div className="relative">
                <p className="text-2xl font-bold tracking-tight">{t('svc_pay_title')}</p>
                <p className="mt-2 max-w-[36ch] text-sm leading-relaxed text-white/80">
                  {t('svc_pay_desc')}
                </p>
                <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-xs font-bold ring-1 ring-white/20">
                  <span className="size-1.5 rounded-full bg-white animate-pulse" />
                  {t('svc_pay_chip')}
                </span>
              </div>
            </Link>
          </Reveal>

          {services.map(({ href, icon: Icon, title, desc }, i) => (
            <Reveal key={title} delay={reduced ? 0 : 0.05 * i}>
              <Link
                href={href}
                className="group relative flex h-full min-h-[176px] flex-col rounded-[1.5rem] border border-border/70 bg-surface p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <div className="flex items-start justify-between">
                  <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-brand transition-transform duration-200 group-hover:scale-105">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <ArrowUpRight
                    className="size-4 text-muted-foreground opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-auto">
                  <p className="text-base font-bold text-foreground">{t(title)}</p>
                  <p
                    className={cn(
                      'mt-1 text-sm leading-relaxed text-muted-foreground',
                      i >= 4 && 'hidden md:block',
                    )}
                  >
                    {t(desc)}
                  </p>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>

        <Reveal className="mt-8 flex justify-center" delay={0.1}>
          <Button variant="outline" asChild className="h-12 rounded-2xl px-7 text-sm font-semibold">
            <Link href="/services">
              {t('footer_services')}
              <ArrowUpRight className="ml-2 size-4" aria-hidden="true" />
            </Link>
          </Button>
        </Reveal>
      </div>
    </section>
  );
}

export default ServicesBento;