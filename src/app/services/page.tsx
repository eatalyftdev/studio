
'use client';

import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { useRouter, usePathname } from 'next/navigation';
import {
  Bell,
  Baby,
  BedDouble,
  Bus,
  Send,
  ShoppingBag,
  Wallet,
  Wrench,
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
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { useUserNotifications } from '@/hooks/use-user-notifications';

const services = [
  { icon: Bus, title: 'Bus booking', href: '/bus', sub: 'Core service', desc: 'Book inter-city buses across Cameroon with trusted agencies.', color: 'text-cyan-600', bg: 'bg-cyan-500/10' },
  { icon: BedDouble, title: 'Hotel stays', href: '/hotel', sub: 'Core service', desc: 'Find and manage comfortable stays through one travel flow.', color: 'text-indigo-600', bg: 'bg-indigo-500/10' },
  { icon: Wrench, title: 'Handyman', href: '/handyman', sub: 'Core service', desc: 'Request verified technicians for repairs and maintenance.', color: 'text-amber-600', bg: 'bg-amber-500/10' },
  { icon: Baby, title: 'Nanny & care', href: '/nanny', sub: 'Core service', desc: 'Find dependable home-care support for your family.', color: 'text-pink-600', bg: 'bg-pink-500/10' },
  { icon: Send, title: 'Agent delivery', href: '/agent/requests', sub: 'Agent fulfillment', desc: 'Request, assign, fulfill, and confirm without live GPS matching.', color: 'text-orange-600', bg: 'bg-orange-500/10' },
  { icon: ShoppingBag, title: 'Agent shopping', href: '/shop', sub: 'Agent fulfillment', desc: 'Have an Agent source essentials from trusted partners.', color: 'text-emerald-600', bg: 'bg-emerald-500/10' },
  { icon: Wallet, title: 'EataPay', href: '/wallet', sub: 'Payments', desc: 'Pay securely in XAF with MTN MoMo, Orange Money, or EataPay.', color: 'text-green-600', bg: 'bg-green-500/10' },
];

export default function ServicesPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const { activities } = useUserNotifications(user?.uid);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace('/login');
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

  const heroImage = { imageUrl: '/images/services/hotel-stay.jpg', description: 'Comfortable hotel room prepared for a guest' };

  return (
    <div className="bg-background font-display text-foreground min-h-screen animate-in fade-in duration-1000">
        <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border/50 px-6 py-4">
            <div className="max-w-7xl mx-auto flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Vertical Ecosystem</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Global Services</h1>
                    </div>
                </div>
                <Button asChild variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 relative">
                    <Link href="/notifications">
                        <Bell className="size-5" />
                        {hasUnread && (
                            <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full border-2 border-background animate-pulse"></span>
                        )}
                    </Link>
                </Button>
            </div>
        </header>

        <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 space-y-12 md:space-y-16 pb-40">
            <section className="relative h-[320px] md:h-[450px] rounded-[3rem] overflow-hidden group shadow-2xl shadow-primary/10">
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
                
                <div className="relative z-10 flex h-full flex-col justify-end p-8 md:p-12 gap-3">
                    <div className="flex items-center gap-2">
                        <span className="px-4 py-1.5 rounded-full bg-primary/20 border border-primary/30 backdrop-blur-md text-[10px] font-black text-white uppercase tracking-widest">
                            Focused core services
                        </span>
                    </div>
                    <h1 className="text-4xl md:text-7xl font-black text-white tracking-tighter uppercase leading-[0.9]">One network.<br/> <span className="text-primary">Real services.</span></h1>
                    <p className="text-white/70 text-base md:text-xl font-medium leading-relaxed max-w-xl mt-2">Book travel, request home support, use Agent fulfillment, and manage secure XAF payments in one focused experience.</p>
                </div>
            </section>

            <section className="space-y-10">
                <div className="flex items-center justify-between px-1">
                    <div className="flex flex-col gap-1">
                        <h3 className="text-2xl md:text-3xl font-black uppercase tracking-tighter">Core services</h3>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Travel, home support, Agent fulfillment, and payments</p>
                    </div>
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black uppercase tracking-widest border-primary/20 text-primary bg-primary/5">
                        {services.length} Core Nodes
                    </Badge>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {services.map((service, index) => (
                        <Link key={service.title} href={service.href} className="group flex flex-col items-start gap-6 p-8 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 hover:bg-secondary/50 transition-all duration-700 shadow-sm active:scale-[0.98] overflow-hidden relative">
                            <div className={cn("size-16 rounded-[1.5rem] flex items-center justify-center shrink-0 shadow-xl transition-all duration-700 group-hover:scale-110", service.bg, service.color)}>
                                <service.icon className="size-8" />
                            </div>
                            <div className="space-y-2">
                                <div className="flex items-center gap-3">
                                    <h3 className="text-xl font-black text-foreground uppercase tracking-tighter leading-none">{service.title}</h3>
                                    <Badge variant="secondary" className="text-[8px] h-4 font-black uppercase px-1.5 bg-secondary/50">{service.sub}</Badge>
                                </div>
                                <p className="text-xs text-muted-foreground font-medium leading-relaxed group-hover:text-foreground transition-colors">{service.desc}</p>
                            </div>
                            
                            <div className="absolute right-8 bottom-8 size-10 rounded-2xl bg-secondary/50 flex items-center justify-center opacity-0 group-hover:opacity-100 group-hover:translate-x-2 transition-all duration-500">
                                <ChevronRight className="size-5 text-primary" />
                            </div>
                            
                            <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </Link>
                    ))}
                </div>
            </section>
            
            <section className="pt-8">
                 <div className="p-10 md:p-16 rounded-[3rem] bg-primary text-white relative overflow-hidden group shadow-2xl shadow-primary/20">
                    <div className="absolute top-0 right-0 p-12 opacity-10 rotate-12 transition-transform [transition-duration:2000ms] group-hover:scale-110 group-hover:rotate-0">
                        <ShieldCheck size={320} />
                    </div>
                    <div className="max-w-2xl relative z-10 space-y-6">
                        <h4 className="text-3xl md:text-5xl font-black uppercase tracking-tighter leading-none">Trust built into every service <br/> and settlement</h4>
                        <p className="text-base md:text-lg font-medium text-white/80 leading-relaxed uppercase tracking-widest opacity-80">
                            Every booking and request is supported by verified partners, clear service stages, and secure XAF settlement through EataPay.
                        </p>
                        <Button variant="secondary" className="mt-4 h-16 px-10 rounded-2xl bg-white text-primary font-black uppercase tracking-[0.2em] text-xs shadow-2xl active:scale-95 transition-all">
                            Security Documentation
                        </Button>
                    </div>
                 </div>
            </section>
        </main>
        
        <BottomNav />
    </div>
  );
}
