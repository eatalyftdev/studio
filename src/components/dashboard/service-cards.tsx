'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Baby,
  BedDouble,
  Bus,
  Gamepad2,
  Gift,
  Home,
  Receipt,
  Smartphone,
  Wrench,
} from 'lucide-react';
import { useTranslation } from '@/lib/i18n';

interface SuperAppServiceTile {
  slug: string;
  name: string;
  subtitle: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  fallbackArt?: string;
}

const ORDERED_SUPER_APP_SERVICES: SuperAppServiceTile[] = [
  {
    slug: 'bus',
    name: 'Bus Booking',
    subtitle: 'Intercity seats & QR tickets',
    href: '/bus',
    icon: Bus,
    accent: 'from-rose-500/15 to-red-600/5 text-rose-600',
    fallbackArt: '/images/services/bus-fleet-hero.jpg',
  },
  {
    slug: 'esim',
    name: 'Travel eSIM',
    subtitle: 'Instant 4G/5G roaming data',
    href: '/esim',
    icon: Smartphone,
    accent: 'from-sky-500/15 to-blue-600/5 text-sky-600',
    fallbackArt: '/images/services/esim-travel.jpg',
  },
  {
    slug: 'nanny',
    name: 'Nanny & Care',
    subtitle: 'Verified childcare support',
    href: '/nanny',
    icon: Baby,
    accent: 'from-amber-500/15 to-orange-600/5 text-amber-600',
    fallbackArt: '/dashboard-assets/illustrations/service-nanny.svg',
  },
  {
    slug: 'gift-cards',
    name: 'Gift Cards',
    subtitle: 'Instant digital vouchers',
    href: '/gift-cards',
    icon: Gift,
    accent: 'from-purple-500/15 to-indigo-600/5 text-purple-600',
  },
  {
    slug: 'billpay',
    name: 'Bill Payments',
    subtitle: 'ENEO, DSTV, CamWater & airtime',
    href: '/billpay',
    icon: Receipt,
    accent: 'from-emerald-500/15 to-teal-600/5 text-emerald-600',
  },
  {
    slug: 'handyman',
    name: 'Handyman',
    subtitle: 'Plumbing, electrical & repairs',
    href: '/handyman',
    icon: Wrench,
    accent: 'from-orange-500/15 to-red-500/5 text-orange-600',
    fallbackArt: '/dashboard-assets/illustrations/service-handyman.svg',
  },
  {
    slug: 'hotel',
    name: 'Hotel Booking',
    subtitle: 'Verified rooms & stays',
    href: '/hotels',
    icon: BedDouble,
    accent: 'from-indigo-500/15 to-blue-500/5 text-indigo-600',
    fallbackArt: '/dashboard-assets/illustrations/service-hotel.svg',
  },
  {
    slug: 'realty',
    name: 'Real Estate',
    subtitle: 'Homes, apartments & land',
    href: '/realty',
    icon: Home,
    accent: 'from-teal-500/15 to-emerald-500/5 text-teal-600',
  },
  {
    slug: 'games',
    name: 'Games & Rewards',
    subtitle: 'Play & earn loyalty stars',
    href: '/games',
    icon: Gamepad2,
    accent: 'from-fuchsia-500/15 to-pink-500/5 text-fuchsia-600',
    fallbackArt: '/images/services/games-controller.jpg',
  },
];

function isRenderableImage(url?: string): boolean {
  if (!url) return false;
  return /\.(png|jpe?g|webp|gif|svg|avif)(\?.*)?$/i.test(url) || url.startsWith('/') || url.includes('firebasestorage') || url.includes('unsplash.com');
}

export function ServiceCards() {
  const { t } = useTranslation();
  const [mediaMap, setMediaMap] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch('/api/public/service-media', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.media) setMediaMap(d.media);
      })
      .catch(() => {});
  }, []);

  return (
    <section aria-label={t('services_title')} className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
          {t('services_title') || 'Services'}
        </h3>
        <Link href="/services" prefetch={false} className="inline-flex items-center gap-1 text-xs font-extrabold text-brand no-underline hover:underline">
          <span>All services</span>
          <ArrowRight className="size-3.5" />
        </Link>
      </div>

      {/* Compact mobile-friendly 2-column (mobile) / 3-column (desktop) super-app grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {ORDERED_SUPER_APP_SERVICES.map((svc) => {
          const Icon = svc.icon;
          const rawUrl = mediaMap[svc.slug] || svc.fallbackArt;
          const hasImg = isRenderableImage(rawUrl);

          return (
            <Link
              key={svc.slug}
              href={svc.href}
              prefetch={false}
              className="group flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md active:scale-[0.98]"
            >
              <div className={`relative flex h-20 w-full items-center justify-center overflow-hidden bg-gradient-to-br ${svc.accent}`}>
                {hasImg && rawUrl ? (
                  <img
                    src={rawUrl}
                    alt={svc.name}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex size-11 items-center justify-center rounded-2xl bg-background/90 shadow-sm ring-1 ring-border/50 transition-transform duration-300 group-hover:scale-110">
                    <Icon className="size-5" />
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between p-3">
                <div>
                  <p className="truncate text-xs font-extrabold text-foreground sm:text-sm">
                    {svc.name}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                    {svc.subtitle}
                  </p>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}