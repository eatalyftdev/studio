
'use client';

import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { useRouter } from 'next/navigation';
import {
  Car,
  Utensils,
  Package,
  Bell,
  Bus,
  Wrench,
  Ticket,
  Truck,
  Sparkles,
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  Compass as CompassIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNav from '@/components/bottom-nav';
import { useEffect, useMemo, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { useUserNotifications } from '@/hooks/use-user-notifications';

const services = [
  { icon: Car, title: 'LyftGo', href: '/ride', sub: 'Mobility Pilot', desc: 'Secure urban rides', color: 'text-primary', bg: 'bg-primary/10' },
  { icon: Utensils, title: 'Eatz', href: '/food', sub: 'Culinary Hub', desc: 'Gourmet meal delivery', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  { icon: Package, title: 'E-Send', href: '/parcel', sub: 'Logistics Hub', desc: 'Global parcel tracking', color: 'text-orange-500', bg: 'bg-orange-500/10' },
  { icon: Bus, title: 'Travey', href: '/bus', sub: 'Inter-City', desc: 'Bus ticket booking', color: 'text-blue-500', bg: 'bg-blue-500/10' },
  { icon: Wrench, title: 'FixHub', href: '/handyman', sub: 'Services', desc: 'Professional repairs', color: 'text-purple-500', bg: 'bg-purple-500/10' },
  { icon: Sparkles, title: 'Nanny', href: '/nanny', sub: 'Care Core', desc: 'Reliable home support', color: 'text-pink-500', bg: 'bg-pink-500/10' },
  { icon: Ticket, title: 'FlyHub', href: '/travel', sub: 'Global Travel', desc: 'Flights & Hotel stays', color: 'text-cyan-500', bg: 'bg-cyan-500/10' },
  { icon: Truck, title: 'Cargo', href: '#', sub: 'Fleet Logic', desc: 'Heavy transport solutions', color: 'text-slate-500', bg: 'bg-slate-500/10' },
];

export default function ServicesPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const { activities } = useUserNotifications(user?.uid);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
    const stored = localStorage.getItem('user_last_read_notif') || '0';
    setLastReadTimestamp(parseInt(stored));
  }, [isUserLoading, user, router]);

  const hasUnread = useMemo(() => {
    return activities.some(a => a.timestamp.getTime() > lastReadTimestamp);
  }, [activities, lastReadTimestamp]);

  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }

  const heroImage = PlaceHolderImages.find(img => img.id === 'driver-onboarding-hero');

  return (
    <div className="bg-background font-display text-foreground overflow-x-hidden pb-32 max-w-md mx-auto min-h-screen border-x border-border/50 shadow-2xl animate-in fade-in duration-1000">
        <header className="sticky top-0 z-50 flex items-center bg-background/90 backdrop-blur-md p-4 justify-between border-b border-border/50">
            <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft className="size-5" />
            </Button>
            <h2 className="text-sm font-black uppercase tracking-[0.3em]">Ecosystem Catalog</h2>
            <Button asChild variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50 relative">
                <Link href="/notifications">
                    <Bell className="size-5" />
                    {hasUnread && (
                        <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full border-2 border-background animate-pulse"></span>
                    )}
                </Link>
            </Button>
        </header>

        <main className="p-6 flex flex-col gap-8">
            <section className="relative h-[320px] rounded-[2rem] overflow-hidden group shadow-2xl shadow-primary/10">
                {heroImage && 
                    <Image
                        src={heroImage.imageUrl}
                        alt={heroImage.description}
                        fill
                        className="object-cover transition-transform duration-[length:3000ms] group-hover:scale-110"
                        priority
                    />
                }
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent"></div>
                <div className="absolute inset-0 bg-primary/10 mix-blend-overlay"></div>
                
                <div className="relative z-10 flex h-full flex-col justify-end p-8 gap-3">
                    <div className="flex items-center gap-2">
                        <span className="px-3 py-1 rounded-full bg-primary/20 border border-primary/30 backdrop-blur-md text-[9px] font-black text-white uppercase tracking-widest">
                            Horizon Active
                        </span>
                    </div>
                    <h1 className="text-4xl font-black text-white tracking-tighter uppercase leading-[0.9]">Infinite <br/> <span className="text-primary">Capabilities</span></h1>
                    <p className="text-white/70 text-sm font-medium leading-relaxed max-w-[85%] mt-1">Unified smart mobility and on-demand precision for the modern era.</p>
                </div>
            </section>

            <section>
                <div className="flex items-center justify-between mb-6 px-1">
                    <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em]">Vertical Segments</h3>
                    <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary">{services.length} Live Modes</Badge>
                </div>
                <div className="grid grid-cols-1 gap-4">
                    {services.map((service, index) => (
                        <Link key={service.title} href={service.href} className="group flex items-center gap-5 p-5 rounded-[1.5rem] bg-card border border-border/50 hover:border-primary/30 hover:bg-secondary/50 transition-all duration-500 shadow-sm active:scale-[0.98] overflow-hidden relative">
                            <div className={cn("size-14 rounded-2xl flex items-center justify-center shrink-0 shadow-sm transition-transform duration-500 group-hover:scale-110", service.bg, service.color)}>
                                <service.icon className="size-7" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-lg font-black text-foreground uppercase tracking-tighter">{service.title}</h3>
                                    <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-40">• {service.sub}</span>
                                </div>
                                <p className="text-xs text-muted-foreground font-medium mt-0.5 group-hover:text-foreground transition-colors">{service.desc}</p>
                            </div>
                            <ChevronRight className="size-5 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </Link>
                    ))}
                </div>
            </section>
            
            <section className="py-4">
                 <div className="p-6 rounded-[2rem] bg-primary text-white relative overflow-hidden group shadow-xl shadow-primary/20">
                    <div className="absolute top-0 right-0 p-8 opacity-10 rotate-12 transition-transform group-hover:scale-110">
                        <ShieldCheck size={160} />
                    </div>
                    <h4 className="text-xl font-black uppercase tracking-tighter relative z-10">Horizon Protocol</h4>
                    <p className="text-sm font-medium text-white/80 mt-2 leading-relaxed relative z-10">
                        Every service in our ecosystem is protected by the Eatalyft Security Core. Encrypted transactions and verified partners are our baseline.
                    </p>
                    <Button variant="secondary" className="mt-6 w-full h-12 rounded-xl bg-white text-primary font-black uppercase tracking-widest text-xs relative z-10 shadow-lg">
                        Security Overview
                    </Button>
                 </div>
            </section>
        </main>
        
        <BottomNav />
    </div>
  );
}
