
'use client';
import Link from 'next/link';
import { Car, Package, Utensils, ShoppingBasket, ArrowRight, Zap, Bus, Sparkles, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';

const primaryServices = [
    { href: '/ride', label: 'Ride', icon: Car, sub: 'Pilot Mobility', color: 'text-primary', bg: 'bg-primary/10' },
    { href: '/food', label: 'Eatz', icon: Utensils, sub: 'Culinary Hub', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
    { href: '/bus', label: 'Travey', icon: Bus, sub: 'Inter-City', color: 'text-blue-500', bg: 'bg-blue-500/10', promo: 'LIVE' },
    { href: '/parcel', label: 'E-Send', icon: Package, sub: 'Logistics Hub', color: 'text-orange-500', bg: 'bg-orange-500/10' }
];

const secondaryServices = [
    { href: '/handyman', label: 'FixHub', icon: Wrench, sub: 'Technical Service', color: 'text-purple-500', bg: 'bg-purple-500/10' },
    { href: '/nanny', label: 'LyftCare', icon: Sparkles, sub: 'Premium Home', color: 'text-pink-500', bg: 'bg-pink-500/10' }
];

export function QuickAccess() {
    return (
        <section className="animate-in fade-in slide-in-from-bottom-2 duration-1000">
            <div className="flex items-center justify-between mb-6 px-1">
                <div className="flex flex-col">
                    <h3 className="text-foreground text-2xl font-black uppercase tracking-tighter">Mission Control</h3>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified Ecosystem Access</p>
                </div>
                <Link href="/services" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-1.5 group">
                    View Catalog <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
                </Link>
            </div>
            
            <div className="space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {primaryServices.map(service => (
                        <Link href={service.href} key={service.label} className="group relative flex flex-col items-start p-6 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 hover:bg-secondary/50 transition-all duration-700 shadow-sm overflow-hidden active:scale-[0.98]">
                            <div className={cn("size-14 rounded-2xl flex items-center justify-center mb-6 transition-all duration-700 group-hover:scale-110 shadow-sm border border-white/5", service.bg, service.color)}>
                                <service.icon className="size-7" />
                            </div>
                            <div className="space-y-1">
                                <span className="text-foreground font-black text-xl tracking-tighter uppercase leading-none">{service.label}</span>
                                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest opacity-60">{service.sub}</p>
                            </div>
                            {service.promo && (
                                <span className="absolute top-6 right-6 bg-primary text-[8px] text-white font-black px-2 py-0.5 rounded-full uppercase tracking-widest shadow-lg shadow-primary/20 animate-pulse border border-white/10">
                                    {service.promo}
                                </span>
                            )}
                            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </Link>
                    ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {secondaryServices.map(service => (
                        <Link href={service.href} key={service.label} className="group flex items-center gap-6 p-6 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 hover:bg-secondary/50 transition-all duration-700 shadow-sm active:scale-[0.98] relative overflow-hidden">
                            <div className={cn("size-14 rounded-2xl flex items-center justify-center shrink-0 shadow-sm border border-white/5 transition-all duration-700 group-hover:scale-110", service.bg, service.color)}>
                                <service.icon className="size-7" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <h4 className="text-lg font-black uppercase tracking-tighter text-foreground">{service.label}</h4>
                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">{service.sub}</p>
                            </div>
                            <div className="size-10 rounded-xl bg-secondary flex items-center justify-center opacity-0 group-hover:opacity-100 group-hover:translate-x-2 transition-all duration-500">
                                <ChevronRight className="size-5 text-primary" />
                            </div>
                            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </Link>
                    ))}
                </div>
            </div>
        </section>
    );
}
