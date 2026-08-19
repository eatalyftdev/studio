'use client';

import Image from 'next/image';
import { Baby, BedDouble, Bus, ChevronRight, Send, ShoppingBag, Wallet, Wrench } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useModules } from '@/hooks/use-modules';
import type { ModuleSlug } from '@/lib/modules-config';

const services: Array<{
  icon: typeof Bus;
  title: string;
  description: string;
  href: string;
  module: ModuleSlug;
  color: string;
  bg: string;
  image: string;
}> = [
  { icon: Bus, title: 'Bus booking', description: 'Reserve inter-city seats with trusted agencies, digital tickets, and XAF payment options.', href: '/services/bus', module: 'bus_transit', color: 'text-cyan-600', bg: 'bg-cyan-500/10', image: '/images/services/bus-booking.jpg' },
  { icon: BedDouble, title: 'Hotel stays', description: 'Find comfortable stays and manage your booking through one clear travel flow.', href: '/services/hotel', module: 'hotel_booking', color: 'text-indigo-600', bg: 'bg-indigo-500/10', image: '/images/services/hotel-stay.jpg' },
  { icon: Wrench, title: 'Handyman', description: 'Connect with trusted technicians for repairs, maintenance, and home services.', href: '/services/handyman', module: 'handyman', color: 'text-amber-600', bg: 'bg-amber-500/10', image: '/images/services/handyman-repair.jpg' },
  { icon: Baby, title: 'Nanny & care', description: 'Request dependable home-care support through a verified local network.', href: '/services/nanny', module: 'lyftcare', color: 'text-pink-600', bg: 'bg-pink-500/10', image: '/images/services/nanny-care.jpg' },
  { icon: Send, title: 'Agent delivery', description: 'Request, assign, fulfill, and confirm deliveries without driver-style live matching.', href: '/parcel', module: 'agent_delivery', color: 'text-orange-600', bg: 'bg-orange-500/10', image: '/images/services/agent-delivery.jpg' },
  { icon: ShoppingBag, title: 'Agent shopping', description: 'Ask an Agent to source essentials and coordinate fulfillment from trusted partners.', href: '/shop', module: 'agent_shopping', color: 'text-emerald-600', bg: 'bg-emerald-500/10', image: '/images/services/agent-delivery.jpg' },
  { icon: Wallet, title: 'EataPay', description: 'Pay securely with MTN MoMo, Orange Money, or your EataPay wallet in XAF.', href: '/payments', module: 'eatapay', color: 'text-green-600', bg: 'bg-green-500/10', image: '/images/services/agent-delivery.jpg' },
];

export default function ServicesSection() {
  const { isModuleActive } = useModules();

  return (
    <section id="services" className="overflow-hidden border-y border-border/40 bg-secondary/20 py-24 md:py-32">
      <div className="container mx-auto px-4 md:px-8">
        <div className="grid gap-5 md:grid-cols-12 md:items-end">
          <div className="md:col-span-8">
            <span className="inline-flex rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-primary">The focused core</span>
            <h2 className="mt-5 text-4xl font-black leading-[0.95] tracking-tighter md:text-7xl">One app.<br /><span className="text-muted-foreground">Every essential move.</span></h2>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground md:col-span-4 md:text-right">Bus · Stay · Care · Agent · Pay</p>
        </div>

        <div className="mt-16 space-y-0">
          {services.map((service, index) => {
            const isActive = isModuleActive(service.module);
            const href = isActive ? service.href : `/service-unavailable?module=${encodeURIComponent(service.title)}`;
            return (
              <div key={service.title} className="grid items-center gap-8 border-t border-border/50 py-12 md:grid-cols-12 md:gap-10 md:py-16">
                <div className={cn('md:col-span-5', index % 2 === 1 && 'md:order-2')}>
                  <span className={cn('grid size-12 place-items-center rounded-2xl', service.bg, service.color)}><service.icon size={22} strokeWidth={1.75} /></span>
                  <h3 className="mt-6 text-2xl font-black tracking-tight">{service.title}</h3>
                  <p className="mt-4 max-w-[48ch] leading-relaxed text-muted-foreground">{service.description}</p>
                  <Link href={href} className="group mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-primary transition-colors hover:text-primary/70" prefetch={false}>
                    {isActive ? 'Explore service' : 'View status'}<ChevronRight size={15} className="transition-transform duration-300 group-hover:translate-x-1" />
                  </Link>
                </div>
                <div className={cn('relative overflow-hidden rounded-[2rem] border border-border/50 md:col-span-7', index % 2 === 1 && 'md:order-1')}>
                  <div className="relative aspect-[16/9] bg-gradient-to-br from-primary/10 via-background to-secondary">
                    <Image src={service.image} alt={service.title} fill sizes="(max-width: 768px) 100vw, 58vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-t from-background/70 via-transparent to-transparent" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
