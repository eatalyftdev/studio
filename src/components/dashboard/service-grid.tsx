'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, BedDouble, Baby, Bus, Send, ShoppingBag, Wallet, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useModules } from '@/hooks/use-modules';
import type { ModuleSlug } from '@/lib/modules-config';

interface ServiceConfig {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  href: string;
  variant: 'red' | 'black' | 'white';
  imageUrl: string;
  icon: typeof Bus;
  module: ModuleSlug;
}

const SERVICE_CONFIG: ServiceConfig[] = [
  {
    id: 'bus', title: 'BUS BOOKING', subtitle: 'Travel across Cameroon with trusted agencies', badge: 'Core service',
    href: '/bus', variant: 'red', imageUrl: '/images/services/bus-booking.jpg', icon: Bus, module: 'bus_transit',
  },
  {
    id: 'hotel', title: 'HOTEL STAYS', subtitle: 'Find comfortable stays with secure XAF payments', badge: 'Core service',
    href: '/hotels', variant: 'black', imageUrl: '/images/services/hotel-stay.jpg', icon: BedDouble, module: 'hotel_booking',
  },
  {
    id: 'handyman', title: 'HANDYMAN', subtitle: 'Request trusted help for repairs and maintenance', badge: 'Core service',
    href: '/handyman', variant: 'white', imageUrl: '/images/services/handyman-repair.jpg', icon: Wrench, module: 'handyman',
  },
  {
    id: 'nanny', title: 'NANNY & CARE', subtitle: 'Dependable support for home and family care', badge: 'Core service',
    href: '/nanny', variant: 'white', imageUrl: '/images/services/nanny-care.jpg', icon: Baby, module: 'lyftcare',
  },
  {
    id: 'agent', title: 'AGENT DELIVERY', subtitle: 'Request, assign, fulfill, and confirm without live GPS', badge: 'Agent fulfillment',
    href: '/agent/requests', variant: 'black', imageUrl: '/images/services/agent-delivery.jpg', icon: Send, module: 'agent_delivery',
  },
  {
    id: 'shopping', title: 'AGENT SHOPPING', subtitle: 'Have an Agent source everyday essentials', badge: 'Agent fulfillment',
    href: '/shop', variant: 'white', imageUrl: '/images/services/agent-delivery.jpg', icon: ShoppingBag, module: 'agent_shopping',
  },
  {
    id: 'payments', title: 'EATAPAY', subtitle: 'Pay securely in XAF with local payment methods', badge: 'Payments',
    href: '/profile/wallet', variant: 'red', imageUrl: '/images/services/agent-delivery.jpg', icon: Wallet, module: 'eatapay',
  },
];

export function ServiceGrid() {
  const { isModuleActive } = useModules();
  const visibleServices = SERVICE_CONFIG.filter(service => isModuleActive(service.module));

  return (
    <section className="space-y-3 px-4" aria-label="EataLyft core services">
      <div className="flex items-end justify-between px-1">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.24em] text-[#E31E24]">Your EataLyft network</p>
          <h2 className="mt-1 text-xl font-black tracking-tight text-gray-950">Choose a service</h2>
        </div>
        <Link href="/services" className="text-[10px] font-black uppercase tracking-widest text-gray-500">View all</Link>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {visibleServices.map(service => (
          <ServiceCard key={service.id} {...service} />
        ))}
      </div>
    </section>
  );
}

function ServiceCard({ title, subtitle, badge, href, variant, imageUrl, icon: Icon }: ServiceConfig) {
  const bg = variant === 'red' ? 'bg-[#E31E24]' : variant === 'black' ? 'bg-[#0D0D0D]' : 'bg-white';
  const textColor = variant === 'white' ? 'text-gray-950' : 'text-white';
  const subtitleColor = variant === 'white' ? 'text-gray-500' : 'text-white/70';
  const badgeBg = variant === 'red' ? 'bg-white/20 text-white' : variant === 'black' ? 'bg-white/10 text-white/80' : 'bg-[#E31E24]/10 text-[#E31E24]';
  const arrowBg = variant === 'white' ? 'bg-black/10 text-gray-800' : 'bg-white/20 text-white';

  return (
    <Link href={href} className={cn('relative min-h-[164px] overflow-hidden rounded-2xl border p-3 transition-transform active:scale-[0.98]', bg, variant === 'white' ? 'border-gray-100' : 'border-transparent')}>
      <div className="absolute bottom-0 right-0 h-[72%] w-[58%] overflow-hidden rounded-tl-2xl">
        <Image src={imageUrl} alt={title} fill className="object-cover object-center opacity-90" sizes="180px" />
        <div className={cn('absolute inset-0', variant === 'red' ? 'bg-gradient-to-r from-[#E31E24] via-[#E31E24]/35 to-transparent' : variant === 'black' ? 'bg-gradient-to-r from-[#0D0D0D] via-[#0D0D0D]/35 to-transparent' : 'bg-gradient-to-r from-white via-white/40 to-transparent')} />
      </div>
      <div className="relative z-10 flex h-full flex-col justify-between gap-4">
        <div className="space-y-1">
          <div className={cn('flex size-7 items-center justify-center rounded-lg', variant === 'white' ? 'bg-[#E31E24]/10 text-[#E31E24]' : 'bg-white/15 text-white')}>
            <Icon size={15} />
          </div>
          <p className={cn('pt-1 text-[12px] font-black leading-tight tracking-tight', textColor)}>{title}</p>
          <p className={cn('max-w-[155px] text-[9px] font-semibold leading-snug', subtitleColor)}>{subtitle}</p>
        </div>
        <div className="flex items-center justify-between">
          <span className={cn('rounded-full px-2 py-1 text-[8px] font-black uppercase tracking-widest', badgeBg)}>{badge}</span>
          <div className={cn('flex size-7 items-center justify-center rounded-full', arrowBg)}><ArrowRight size={13} /></div>
        </div>
      </div>
    </Link>
  );
}
