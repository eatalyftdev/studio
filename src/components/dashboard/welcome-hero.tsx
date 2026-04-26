'use client';

/**
 * EataLyft Horizon — Mobile-First Welcome Hero.
 * Big red welcome card with greeting, "Tap to pay", and the 4 primary service shortcuts + More.
 * Matches the new mobile dashboard design system.
 */

import Link from 'next/link';
import { useMemo } from 'react';
import { Car, Utensils, Package, ShoppingBasket, Grid3X3, Wifi } from 'lucide-react';
import { cn } from '@/lib/utils';

type WelcomeHeroProps = {
  firstName: string;
  walletBalance: number;
};

const SERVICES = [
  { icon: Car,            label: 'Ride',   sub: 'LyftGo',       href: '/ride'   },
  { icon: Utensils,       label: 'Food',   sub: 'Eatz',         href: '/food'   },
  { icon: Package,        label: 'Parcel', sub: 'Send anything', href: '/parcel' },
  { icon: ShoppingBasket, label: 'Shop',   sub: 'Essentials',   href: '/shop'   },
];

export function WelcomeHero({ firstName, walletBalance }: WelcomeHeroProps) {
  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  return (
    <section className="relative rounded-[2.5rem] overflow-hidden bg-gradient-to-br from-primary via-red-600 to-red-700 shadow-2xl shadow-primary/30 animate-in zoom-in-95 duration-700">
      {/* Decorative glows */}
      <div className="absolute -top-12 -right-12 size-44 bg-white/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 size-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />

      <div className="relative z-10 p-6 space-y-5">
        {/* Greeting + Tap to pay */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-white text-xl font-black tracking-tighter leading-tight truncate">
              {greeting}, {firstName} <span className="inline-block animate-bounce">👋</span>
            </h2>
            <p className="text-white/80 text-[11px] font-bold mt-1 uppercase tracking-widest">
              What would you like to do today?
            </p>
          </div>
          <Link
            href="/scan"
            className="shrink-0 flex items-center gap-2 px-4 h-11 rounded-2xl bg-black/30 backdrop-blur-md border border-white/10 text-white text-xs font-black uppercase tracking-widest hover:bg-black/50 active:scale-95 transition-all"
          >
            <Wifi size={14} className="rotate-45" />
            Tap to pay
          </Link>
        </div>

        {/* 4 service buttons + More */}
        <div className="grid grid-cols-5 gap-2">
          {SERVICES.map(({ icon: Icon, label, sub, href }) => (
            <Link
              key={label}
              href={href}
              className="group flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-2xl bg-white shadow-sm hover:shadow-lg active:scale-[0.96] transition-all duration-300"
            >
              <div className="size-11 rounded-xl bg-secondary/40 flex items-center justify-center text-foreground group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                <Icon size={20} strokeWidth={2.2} />
              </div>
              <span className="text-foreground text-[11px] font-black tracking-tight leading-none">{label}</span>
              <span className="text-muted-foreground text-[8px] font-bold uppercase tracking-widest leading-none truncate max-w-full">{sub}</span>
            </Link>
          ))}
          <Link
            href="/services"
            className="group flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 hover:bg-white/25 active:scale-[0.96] transition-all duration-300"
          >
            <div className="size-11 rounded-xl bg-white/20 flex items-center justify-center text-white">
              <Grid3X3 size={20} strokeWidth={2.2} />
            </div>
            <span className="text-white text-[11px] font-black tracking-tight leading-none">More</span>
            <span className="text-white/60 text-[8px] font-bold uppercase tracking-widest leading-none">All apps</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
