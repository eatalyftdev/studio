'use client';
import Link from 'next/link';
import { Car, Package, Utensils, ArrowRight, Bus, ChevronRight, Wrench, Sparkles, MapPin, Bell, ShieldCheck, Zap, Activity } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEffect, useState } from 'react';
import { useFirestore } from '@/firebase/provider';
import { collection, query, where, getCountFromServer } from 'firebase/firestore';

const otherPrimaryServices = [
    { href: '/ride',   label: 'Ride',   icon: Car,      sub: 'Pilot Mobility',  color: 'text-primary',      bg: 'bg-primary/10'      },
    { href: '/food',   label: 'Eatz',   icon: Utensils, sub: 'Culinary Hub',    color: 'text-emerald-500',  bg: 'bg-emerald-500/10'  },
    { href: '/parcel', label: 'E-Send', icon: Package,  sub: 'Logistics Hub',   color: 'text-orange-500',   bg: 'bg-orange-500/10'   },
];

const secondaryServices = [
    { href: '/handyman', label: 'FixHub',    icon: Wrench,   sub: 'Technical Service', color: 'text-purple-500', bg: 'bg-purple-500/10' },
    { href: '/nanny',    label: 'LyftCare',  icon: Sparkles, sub: 'Premium Home',      color: 'text-pink-500',   bg: 'bg-pink-500/10'   },
];

function TraveyFeatureCard() {
    const firestore = useFirestore();
    const [boardingCount, setBoardingCount] = useState<number | null>(null);
    const [scheduledCount, setScheduledCount] = useState<number | null>(null);

    useEffect(() => {
        if (!firestore) return;
        (async () => {
            try {
                const [boardingSnap, scheduledSnap] = await Promise.all([
                    getCountFromServer(query(collection(firestore, 'trips'), where('status', '==', 'boarding'))),
                    getCountFromServer(query(collection(firestore, 'trips'), where('status', '==', 'scheduled'))),
                ]);
                setBoardingCount(boardingSnap.data().count);
                setScheduledCount(scheduledSnap.data().count);
            } catch { /* non-fatal */ }
        })();
    }, [firestore]);

    const hasBoarding = boardingCount !== null && boardingCount > 0;

    return (
        <Link
            href="/bus"
            className="group col-span-2 relative flex flex-col sm:flex-row items-stretch gap-0 rounded-[2.5rem] overflow-hidden border border-blue-500/20 hover:border-blue-500/40 bg-card shadow-sm hover:shadow-xl transition-all duration-700 active:scale-[0.98]"
        >
            {/* Left: Visual panel */}
            <div className="relative sm:w-56 shrink-0 bg-gradient-to-br from-blue-600 via-blue-500 to-blue-700 p-7 flex flex-col justify-between overflow-hidden">
                <div className="absolute -top-6 -right-6 size-32 bg-white/10 rounded-full blur-2xl" />
                <div className="absolute -bottom-8 -left-4 size-24 bg-white/10 rounded-full blur-xl" />

                {/* Icon */}
                <div className="relative z-10 size-16 rounded-[1.25rem] bg-white/20 border border-white/20 flex items-center justify-center shadow-lg backdrop-blur-sm">
                    <Bus size={32} className="text-white" />
                </div>

                {/* Live boarding badge */}
                <div className="relative z-10 mt-6 space-y-1">
                    {hasBoarding ? (
                        <div className="flex items-center gap-2">
                            <span className="size-2 rounded-full bg-green-400 animate-pulse shadow-[0_0_6px_#4ade80]" />
                            <span className="text-[10px] font-black text-white/90 uppercase tracking-[0.25em]">
                                {boardingCount} Boarding Now
                            </span>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2">
                            <span className="size-2 rounded-full bg-white/40" />
                            <span className="text-[10px] font-black text-white/60 uppercase tracking-[0.25em]">No Active Boarding</span>
                        </div>
                    )}
                    <p className="text-2xl font-black text-white uppercase tracking-tighter leading-none">Travey</p>
                    <p className="text-[9px] font-bold text-white/60 uppercase tracking-widest">Inter-City Network</p>
                </div>
            </div>

            {/* Right: Info panel */}
            <div className="flex-1 p-7 flex flex-col justify-between bg-card group-hover:bg-secondary/30 transition-colors duration-700">
                {/* Trip stats */}
                <div className="flex items-start justify-between gap-4">
                    <div className="space-y-0.5">
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.25em]">Active Corridors</p>
                        <div className="flex items-end gap-2">
                            <span className="text-3xl font-black tracking-tighter text-foreground leading-none">
                                {scheduledCount !== null ? scheduledCount + (boardingCount ?? 0) : '—'}
                            </span>
                            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mb-1">trips live</span>
                        </div>
                    </div>

                    <div className={cn(
                        "px-3 py-1.5 rounded-full text-[8px] font-black uppercase tracking-widest border",
                        hasBoarding
                            ? "bg-green-500/10 text-green-600 border-green-500/30 animate-pulse"
                            : "bg-blue-500/10 text-blue-600 border-blue-500/30"
                    )}>
                        {hasBoarding ? 'LIVE' : 'SCHEDULED'}
                    </div>
                </div>

                {/* Feature pills */}
                <div className="mt-5 flex flex-wrap gap-2">
                    {[
                        { icon: MapPin,      label: 'Station-Locked' },
                        { icon: Bell,        label: 'Live Alerts'    },
                        { icon: ShieldCheck, label: 'QR Validated'   },
                    ].map(({ icon: Icon, label }) => (
                        <div key={label} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-secondary/60 border border-border/50 group-hover:bg-secondary transition-colors">
                            <Icon size={10} className="text-blue-500 shrink-0" />
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">{label}</span>
                        </div>
                    ))}
                </div>

                {/* CTA row */}
                <div className="mt-5 flex items-center justify-between pt-4 border-t border-border/40">
                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Book your seat →</p>
                    <div className="size-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center group-hover:bg-blue-500 group-hover:border-transparent transition-all duration-500">
                        <ChevronRight size={16} className="text-blue-500 group-hover:text-white transition-colors" />
                    </div>
                </div>
            </div>
        </Link>
    );
}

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

            <div className="space-y-4">
                {/* Featured Travey card (full-width on mobile, 2-col on grid) + 3 services */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {/* Travey spans 2 cols on all sizes */}
                    <TraveyFeatureCard />

                    {/* Other 3 primary services */}
                    {otherPrimaryServices.map(service => (
                        <Link
                            href={service.href}
                            key={service.label}
                            className="group relative flex flex-col items-start p-6 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 hover:bg-secondary/50 transition-all duration-700 shadow-sm overflow-hidden active:scale-[0.98]"
                        >
                            <div className={cn("size-14 rounded-2xl flex items-center justify-center mb-6 transition-all duration-700 group-hover:scale-110 shadow-sm border border-white/5", service.bg, service.color)}>
                                <service.icon className="size-7" />
                            </div>
                            <div className="space-y-1">
                                <span className="text-foreground font-black text-xl tracking-tighter uppercase leading-none">{service.label}</span>
                                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest opacity-60">{service.sub}</p>
                            </div>
                            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity" />
                        </Link>
                    ))}
                </div>

                {/* Secondary services */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {secondaryServices.map(service => (
                        <Link
                            href={service.href}
                            key={service.label}
                            className="group flex items-center gap-6 p-6 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 hover:bg-secondary/50 transition-all duration-700 shadow-sm active:scale-[0.98] relative overflow-hidden"
                        >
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
                            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity" />
                        </Link>
                    ))}
                </div>
            </div>
        </section>
    );
}
