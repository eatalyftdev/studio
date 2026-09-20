'use client';

import {
  Wallet,
  Plane,
  Car,
  ShoppingBag,
  Gamepad2,
  Home,
  UtensilsCrossed,
  Package,
  BedDouble,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from '@/lib/i18n';

const rowA = [
  { icon: Wallet, label: 'EataPay' },
  { icon: Plane, label: 'EataTravel' },
  { icon: Car, label: 'EataRide' },
  { icon: Gamepad2, label: 'EataGames' },
  { icon: BedDouble, label: 'EataStay' },
  { icon: Package, label: 'EataLogistics' },
];

const rowB = [
  { icon: ShoppingBag, label: 'EataShop' },
  { icon: Home, label: 'EataHome' },
  { icon: UtensilsCrossed, label: 'EataFood' },
  { icon: Sparkles, label: 'EataRewards' },
  { icon: Wallet, label: 'EataPay' },
  { icon: Package, label: 'EataLogistics' },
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
          {[...rowA, ...rowA].map((item, i) => (
            <MarqueePill key={`a-${i}`} {...item} />
          ))}
        </ul>
        <ul className="flex w-max gap-3 animate-marquee-reverse motion-reduce:animate-none group-hover/rows:[animation-play-state:paused] [animation-delay:-18s]">
          {[...rowB, ...rowB].map((item, i) => (
            <MarqueePill key={`b-${i}`} {...item} />
          ))}
        </ul>
      </div>
    </section>
  );
}

export default TrustMarquee;