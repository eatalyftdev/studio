'use client';
import Link from 'next/link';
import { Car, Package, Utensils, ShoppingBasket, ArrowRight, Zap, Bus } from 'lucide-react';
import { cn } from '@/lib/utils';

const services = [
    { href: '/ride', label: 'Ride', icon: Car, sub: 'Pilot Service', color: 'text-primary', bg: 'bg-primary/10' },
    { href: '/food', label: 'Eat', icon: Utensils, sub: 'Culinary Hub', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
    { href: '/bus', label: 'Bus', icon: Bus, sub: 'Inter-City', color: 'text-blue-500', bg: 'bg-blue-500/10', promo: 'LIVE' },
    { href: '/parcel', label: 'Send', icon: Package, sub: 'Logistics Core', color: 'text-orange-500', bg: 'bg-orange-500/10' }
];

export function QuickAccess() {
    return (
        <section className="animate-in fade-in slide-in-from-bottom-2 duration-1000">
            <div className="flex items-center justify-between mb-6 px-1">
                <h3 className="text-foreground text-xl font-black uppercase tracking-tighter">Mission Hub</h3>
                <Link href="/services" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-1.5 group">
                    Explore All <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
                </Link>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {services.map(service => (
                    <Link href={service.href} key={service.label} className="group relative flex flex-col items-start p-5 rounded-[1.5rem] bg-card border border-border/50 hover:border-primary/30 hover:bg-secondary/50 transition-all duration-500 shadow-sm overflow-hidden">
                        <div className={cn("size-12 rounded-2xl flex items-center justify-center mb-4 transition-all duration-500 group-hover:scale-110 shadow-sm", service.bg, service.color)}>
                            <service.icon className="size-6" />
                        </div>
                        <div className="space-y-0.5">
                            <span className="text-foreground font-black text-base uppercase tracking-tighter">{service.label}</span>
                            <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-widest opacity-60">{service.sub}</p>
                        </div>
                        {service.promo && (
                             <span className="absolute top-4 right-4 bg-primary text-[8px] text-white font-black px-2 py-0.5 rounded-full uppercase tracking-widest shadow-lg shadow-primary/20 animate-pulse">
                                {service.promo}
                             </span>
                        )}
                        <div className="absolute -right-2 -bottom-2 size-12 bg-primary/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    </Link>
                ))}
            </div>
        </section>
    );
}
