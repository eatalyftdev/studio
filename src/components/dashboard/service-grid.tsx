'use client';

/**
 * Service Grid — 2×2 large photo cards + full-width Quick Ride banner.
 * Cards are module-gated from Firestore `modules` collection.
 * Images are CDN-hosted (Unsplash fallback; swap via admin panel → Firestore assets config).
 */

'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Wifi } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useModules } from '@/hooks/use-modules';
import type { ModuleSlug } from '@/lib/modules-config';

interface ServiceModule {
  id: string;
  label: string;
  isActive: boolean;
}

const SERVICE_CONFIG: Record<string, {
  title: string;
  subtitle: string;
  badge: string;
  href: string;
  variant: 'red' | 'black' | 'white';
  imageUrl: string;
  liveBadge?: boolean;
}> = {
  bus: {
    title: 'BUS TRAVEL',
    subtitle: 'Book tickets to any destination',
    badge: '1,200+ Routes',
    href: '/bus',
    variant: 'red',
    imageUrl: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=600&q=80',
  },
  parcels: {
    title: 'PARCEL DELIVERY',
    subtitle: 'Send parcels fast and securely',
    badge: 'Track Live',
    href: '/parcel',
    variant: 'black',
    imageUrl: 'https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=600&q=80',
    liveBadge: true,
  },
  food: {
    title: 'FOOD DELIVERY',
    subtitle: 'Your favorite meals delivered hot',
    badge: '1000+ Restaurants',
    href: '/food',
    variant: 'white',
    imageUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80',
  },
  shop: {
    title: 'SHOP',
    subtitle: 'Groceries, essentials and more',
    badge: 'Top Stores',
    href: '/shop',
    variant: 'white',
    imageUrl: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80',
  },
};

const GRID_ORDER = ['bus', 'parcels', 'food', 'shop'] as const;
const SERVICE_MODULE: Record<(typeof GRID_ORDER)[number], ModuleSlug> = {
  bus: 'bus_transit',
  parcels: 'agent_delivery',
  food: 'driver_food_delivery',
  shop: 'agent_shopping',
};

export function ServiceGrid() {
  const { isModuleActive } = useModules();

  const activeServices = GRID_ORDER;

  return (
    <div className="px-4 space-y-2">
      {/* 2×2 grid */}
      <div className="grid grid-cols-2 gap-2">
        {activeServices.slice(0, 4).map(id => {
          const cfg = SERVICE_CONFIG[id];
          if (!cfg) return null;
          const isActive = isModuleActive(SERVICE_MODULE[id]);
          return <ServiceCard key={id} {...cfg} isPaused={!isActive} pausedLabel={id === 'food' ? 'Driver delivery paused' : 'Temporarily unavailable'} />;
        })}
      </div>

      {/* Quick Ride — full width */}
      <QuickRideBanner isPaused={!isModuleActive('driver_rides')} />
    </div>
  );
}

function ServiceCard({
  title, subtitle, badge, href, variant, imageUrl, liveBadge, isPaused, pausedLabel,
}: {
  title: string; subtitle: string; badge: string; href: string;
  variant: 'red' | 'black' | 'white'; imageUrl: string; liveBadge?: boolean; isPaused?: boolean; pausedLabel?: string;
}) {
  const bg = variant === 'red' ? 'bg-[#E31E24]' : variant === 'black' ? 'bg-[#0D0D0D]' : 'bg-white';
  const textColor = variant === 'white' ? 'text-gray-900' : 'text-white';
  const subtitleColor = variant === 'white' ? 'text-gray-500' : 'text-white/70';
  const badgeBg = variant === 'red' ? 'bg-white/20 text-white' : variant === 'black' ? 'bg-white/10 text-white/80' : 'bg-[#E31E24]/10 text-[#E31E24]';
  const arrowBg = variant === 'white' ? 'bg-black/10 text-gray-800' : 'bg-white/20 text-white';
  const destination = isPaused ? `/service-unavailable?module=${encodeURIComponent(title)}` : href;

  return (
    <Link
      href={destination}
      className={cn(
        'relative rounded-2xl overflow-hidden flex flex-col justify-between p-3 min-h-[150px] active:scale-[0.98] transition-transform border',
        bg,
        variant === 'white' ? 'border-gray-100' : 'border-transparent',
      )}
    >
      {isPaused && <div className="absolute right-2.5 top-2.5 z-10 rounded-full bg-black/70 px-2 py-0.5 text-[8px] font-black uppercase tracking-widest text-white">{pausedLabel}</div>}

      {/* Live badge */}
      {liveBadge && (
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1 bg-[#E31E24] rounded-full px-2 py-0.5 z-10">
          <Wifi size={8} className="text-white" />
          <span className="text-[8px] font-black text-white uppercase tracking-widest">LIVE</span>
        </div>
      )}

      {/* Image */}
      <div className="absolute right-0 bottom-0 w-[55%] h-[70%] overflow-hidden rounded-tl-2xl">
        <Image
          src={imageUrl}
          alt={title}
          fill
          className="object-cover object-center opacity-90"
          sizes="150px"
        />
        {/* Gradient blend into card */}
        <div className={cn(
          'absolute inset-0',
          variant === 'red' ? 'bg-gradient-to-r from-[#E31E24] via-[#E31E24]/30 to-transparent'
          : variant === 'black' ? 'bg-gradient-to-r from-[#0D0D0D] via-[#0D0D0D]/30 to-transparent'
          : 'bg-gradient-to-r from-white via-white/30 to-transparent',
        )} />
      </div>

      {/* Content */}
      <div className="relative z-10 flex flex-col justify-between h-full">
        <div className="space-y-1">
          <p className={cn('text-[12px] font-black tracking-tight leading-tight', textColor)}>{title}</p>
          <p className={cn('text-[9px] font-semibold leading-snug', subtitleColor)}>{subtitle}</p>
        </div>

        <div className="flex items-center justify-between mt-3">
          <span className={cn('text-[9px] font-black px-2 py-1 rounded-full', badgeBg)}>
            {badge}
          </span>
          <div className={cn('size-7 rounded-full flex items-center justify-center', arrowBg)}>
            <ArrowRight size={13} />
          </div>
        </div>
      </div>
    </Link>
  );
}

function QuickRideBanner({ isPaused }: { isPaused?: boolean }) {
  return (
    <Link
      href={isPaused ? '/service-unavailable?module=Driver%20Ride%20Fulfillment' : '/ride'}
      className="relative flex items-center justify-between rounded-2xl overflow-hidden bg-white border border-gray-100 px-4 py-3 active:scale-[0.99] transition-transform min-h-[80px]"
    >
      {isPaused && <div className="absolute right-3 top-2 z-10 rounded-full bg-black/70 px-2 py-0.5 text-[8px] font-black uppercase tracking-widest text-white">Paused</div>}

      {/* Left */}
      <div className="flex items-center gap-3 flex-1 z-10">
        <div className="size-10 rounded-xl bg-[#E31E24]/10 flex items-center justify-center shrink-0">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-[#E31E24]">
            <rect x="2" y="7" width="16" height="10" rx="2" stroke="currentColor" strokeWidth="2" />
            <circle cx="6"  cy="19" r="2" stroke="currentColor" strokeWidth="2" />
            <circle cx="14" cy="19" r="2" stroke="currentColor" strokeWidth="2" />
            <path d="M18 11h2a2 2 0 012 2v3h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
        <div>
          <p className="text-[13px] font-black text-gray-900 tracking-tight">QUICK RIDE</p>
          <p className="text-[10px] font-medium text-gray-500">Book a ride in seconds and go anywhere</p>
        </div>
      </div>

      {/* Car image */}
      <div className="absolute right-12 bottom-0 w-28 h-16 overflow-hidden">
        <Image
          src="https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=400&q=80"
          alt="Car"
          fill
          className="object-cover object-center"
          sizes="112px"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-transparent to-white/80" />
      </div>

      {/* Arrow button */}
      <div className="relative z-10 size-9 rounded-full bg-[#E31E24]/10 flex items-center justify-center shrink-0">
        <ArrowRight size={16} className="text-[#E31E24]" />
      </div>
    </Link>
  );
}
