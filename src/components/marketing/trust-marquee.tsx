'use client';

import {
  Wallet,
  Plane,
  Bus,
  Gift,
  Gamepad2,
  Home,
  BedDouble,
  Wifi,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { ACTIVE_SERVICES } from '@/lib/services-config';

const SERVICE_ICONS: Record<string, any> = {
  Bus,
  Plane,
  Gift,
  Gamepad2,
  Home,
  BedDouble,
  Wifi,
  Wallet,
};

const rowA = [
  { slug: 'bus-service', label: 'Bus Booking' },
  { slug: 'wallet-service', label: 'EatPay Wallet' },
  { slug: 'gift-cards-service', label: 'Gift Cards' },
  { slug: 'games-service', label: 'Games' },
  { slug: 'realty-service', label: 'Home & Realty' },
  { slug: 'esim-service', label: 'eSIM & Data' },
];

const rowB = [
  { slug: 'wallet-service', label: 'EatPay Wallet' },
  { slug: 'bus-service', label: 'Bus Booking' },
  { slug: 'gift-cards-service', label: 'Gift Cards' },
  { slug: 'esim-service', label: 'eSIM & Data' },
  { slug: 'realty-service', label: 'Home & Realty' },
  { slug: 'games-service', label: 'Games' },
];

function MarqueePill({ icon: Icon, label }: { icon: typeof Wallet; label: string }) {
  return (
    <li className="flex shrink-0 items-center gap-2.5 rounded-full border border-border/60 bg-background/70 px-5 py-2.5 shadow-sm">
      <Icon className="size-4 text-brand" aria-hidden="true" />
      <span className="whitespace-nowrap text-sm font-bold tracking-tight text-foreground">
        {label}
      </span>
    </li>
  );
}

export function TrustMarquee() {
  const { t } = useTranslation();
  return (
    <section aria-label={t('marquee_label')} className="border-y border-border/50 py-12">
      <p className="mx-auto mb-8 max-w-7xl px-4 text-center text-xs font-bold uppercase tracking-[0.2em] text-muted-foreground sm:px-6 lg:px-8">
        {t('marquee_label')}
      </p>
      <div className="group/rows relative flex flex-col gap-4 overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-background to-transparent" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-background to-transparent"
        />
        <ul className="flex w-max gap-3 animate-marquee motion-reduce:animate-none group-hover/rows:[animation-play-state:paused]">
          {rowA.map((item, i) => {
            const Icon = SERVICE_ICONS[ACTIVE_SERVICES.find(s => s.marketingSlug === item.slug)?.icon ?? 'Wallet'] || Wallet;
            return <MarqueePill key={`a-${i}`} icon={Icon} label={item.label} />;
          })}
          {rowA.map((item, i) => {
            const Icon = SERVICE_ICONS[ACTIVE_SERVICES.find(s => s.marketingSlug === item.slug)?.icon ?? 'Wallet'] || Wallet;
            return <MarqueePill key={`a-${i + rowA.length}`} icon={Icon} label={item.label} />;
          })}
        </ul>
        <ul className="flex w-max gap-3 animate-marquee-reverse motion-reduce:animate-none group-hover/rows:[animation-play-state:paused] [animation-delay:-18s]">
          {rowB.map((item, i) => {
            const Icon = SERVICE_ICONS[ACTIVE_SERVICES.find(s => s.marketingSlug === item.slug)?.icon ?? 'Wallet'] || Wallet;
            return <MarqueePill key={`b-${i}`} icon={Icon} label={item.label} />;
          })}
          {rowB.map((item, i) => {
            const Icon = SERVICE_ICONS[ACTIVE_SERVICES.find(s => s.marketingSlug === item.slug)?.icon ?? 'Wallet'] || Wallet;
            return <MarqueePill key={`b-${i + rowB.length}`} icon={Icon} label={item.label} />;
          })}
        </ul>
      </div>
    </section>
  );
}

export default TrustMarquee;